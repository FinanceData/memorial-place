#!/usr/bin/env python3
"""발표자료 10장 생성: docs/deck.md(문안) → public/manual/deck.pptx → deck.pdf

사용: python3 scripts/build-deck.py [--no-pdf]   (npm run deck)

- 16:9(13.333×7.5in), 글꼴 Noto Sans KR(라틴·한글 모두), 제목 28pt · 본문 16pt, 앱 팔레트
- 슬라이드 글자는 모두 docs/deck.md에서 읽는다. 제목 10개는 명세의 문자열과 같아야 한다.
- 글상자마다 줄을 직접 나누고, Noto Sans CJK KR의 실제 글자 폭·줄 높이로 넘침을 검사한다(넘치면 실패).
- 발표자 노트는 슬라이드마다 3~5문장인지 검사한다.
- PDF: LibreOffice(soffice --headless --convert-to pdf). 10쪽인지, 10장 QR이 배포 URL로 읽히는지(zbarimg) 확인한다.
- 화면 캡처(docs/img)를 잘라 .cache/deck/에 두고 넣는다(.cache는 git에 넣지 않는다).
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from lxml import etree
from PIL import Image, ImageFont
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from pptx.oxml.ns import qn
from pptx.util import Emu, Pt

ROOT = Path(__file__).resolve().parent.parent
DECK_MD = ROOT / "docs" / "deck.md"
IMG = ROOT / "docs" / "img"
CACHE = ROOT / ".cache" / "deck"
OUT = ROOT / "public" / "manual" / "deck.pptx"
URL = json.loads((ROOT / "scripts" / "site.json").read_text(encoding="utf-8"))["url"]

# 명세(Phase 6)의 제목 — 순서와 문자열을 그대로 쓴다
EXACT_TITLES = [
    "로키패스 — 시험 전날, 목록이 사라지지 않는 앱",
    "문제: 외운 목록이 시험장에서 증발한다",
    "왜 기존 앱으로는 안 되는가",
    "해결: 5단계를 5개 기능으로",
    "근거: 뇌과학 3개 숫자",
    "시연 ① 자료 → 장면",
    "시연 ② 걷기 → 콕 집어 퀴즈 → 오답방",
    "시연 ③ D-day → .ics → 캘린더",
    "기술: 서버 없는 AI 서비스",
    "마무리: 지금 열어 보세요",
]

FONT = "Noto Sans KR"
TITLE_PT, BODY_PT = 28, 16

# 앱 팔레트(src/index.css) + 연한 바탕색
INK, PAPER, CARD, SUB, LINE = "16181D", "FFFCF5", "FFFFFF", "5C6270", "E7E1D3"
PEN, HL, HOT, OK = "2946FF", "FFE24D", "D6285C", "0E7C70"
PEN_TINT, HL_TINT, HOT_TINT, OK_TINT, PAPER2 = "EEF1FF", "FFF6C7", "FCE8EE", "E3F3F1", "F6F1E6"
WHITE, MUTE, DARK_LINE, PEN_LIGHT, PEN_SOFT = "FFFFFF", "A5AAB8", "3A3F4B", "8EA0FF", "A9B5FF"

SLIDE_W, SLIDE_H = 13.333, 7.5
MX = 0.6  # 좌우 여백
CW = SLIDE_W - 2 * MX  # 본문 폭 12.133

EMU_IN = 914400


def I(v: float) -> Emu:
    return Emu(int(round(v * EMU_IN)))


def RGB(hex6: str) -> RGBColor:
    return RGBColor.from_string(hex6)


# ───────────────────────── 문안 읽기 ─────────────────────────
class SlideText:
    def __init__(self, n: int, title: str):
        self.n, self.title, self.fields, self.notes = n, title, [], ""

    def all(self, key: str) -> list[str]:
        vals = [v for k, v in self.fields if k == key]
        if not vals:
            raise SystemExit(f"docs/deck.md {self.n}장: '- {key}:' 항목이 없습니다")
        return vals

    def get(self, key: str) -> str:
        return self.all(key)[0]

    def parts(self, key: str, value: str | None = None) -> list[str]:
        return [p.strip() for p in (value if value is not None else self.get(key)).split(" | ")]


def lines(value: str) -> list[str]:
    return [p.strip() for p in value.split(" // ")]


def parse_deck(md: str) -> dict[int, SlideText]:
    slides: dict[int, SlideText] = {}
    cur = None
    for raw in md.splitlines():
        line = raw.rstrip()
        m = re.match(r"^## (\d+)\. (.+)$", line)
        if m:
            cur = SlideText(int(m.group(1)), m.group(2).strip())
            slides[cur.n] = cur
        elif cur is None:
            continue
        elif line.startswith("- ") and ": " in line:
            k, v = line[2:].split(": ", 1)
            cur.fields.append((k.strip(), v.strip().replace("{URL}", URL)))
        elif line.startswith("노트:"):
            cur.notes = line[3:].strip()
    return slides


# ───────────────────────── 글자 폭 측정(넘침 검사) ─────────────────────────
FONT_FILES = {
    False: ["/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc"],
    True: ["/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc"],
}
_fonts: dict[bool, ImageFont.FreeTypeFont | None] = {}
LINE_H = 1.45  # Noto Sans CJK KR 한 줄 높이(ascent 1.16 + descent 0.288 em)
WIDTH_SLACK = 0.95  # 글자 폭은 상자 안쪽 폭의 95%까지만 허용(PowerPoint 글꼴 대체 여유)
CHECKED: list[str] = []
PROBLEMS: list[str] = []


def _font(bold: bool):
    if bold not in _fonts:
        _fonts[bold] = None
        for path in FONT_FILES[bold]:
            if not os.path.exists(path):
                continue
            for idx in range(10):
                try:
                    f = ImageFont.truetype(path, 1000, index=idx)
                except OSError:
                    break
                if f.getname()[0] == "Noto Sans CJK KR":
                    _fonts[bold] = f
                    break
            if _fonts[bold]:
                break
    return _fonts[bold]


def text_w(text: str, pt: float, bold: bool = False) -> float:
    """글자 폭(인치). 글꼴이 없으면 한 글자 1em으로 어림한다."""
    f = _font(bold)
    em = f.getlength(text) / 1000 if f else len(text)
    return em * pt / 72


# ───────────────────────── 기본 요소 ─────────────────────────
def _nostyle(shape):
    st = shape._element.find(qn("p:style"))
    if st is not None:
        shape._element.remove(st)


def _shadow(shape, blur=0.14, dist=0.05, alpha=14):
    spPr = shape._element.spPr
    old = spPr.find(qn("a:effectLst"))
    if old is not None:
        spPr.remove(old)
    eff = etree.SubElement(spPr, qn("a:effectLst"))
    sh = etree.SubElement(eff, qn("a:outerShdw"), blurRad=str(int(blur * EMU_IN)), dist=str(int(dist * EMU_IN)),
                          dir="5400000", algn="t", rotWithShape="0")
    clr = etree.SubElement(sh, qn("a:srgbClr"), val=INK)
    etree.SubElement(clr, qn("a:alpha"), val=str(alpha * 1000))


def style_run(run, size=BODY_PT, bold=False, color=INK, hl=None, italic=False):
    f = run.font
    f.size = Pt(size)
    f.bold = bold
    if italic:
        f.italic = True
    f.color.rgb = RGB(color)
    f.name = FONT
    rPr = run._r.get_or_add_rPr()
    rPr.set("lang", "ko-KR")
    rPr.set("altLang", "en-US")
    latin = rPr.find(qn("a:latin"))
    ea = rPr.makeelement(qn("a:ea"), {"typeface": FONT})
    latin.addnext(ea)
    ea.addnext(rPr.makeelement(qn("a:cs"), {"typeface": FONT}))
    if hl:
        h = rPr.makeelement(qn("a:highlight"), {})
        etree.SubElement(h, qn("a:srgbClr"), val=hl)
        latin.addprevious(h)


def _norm(paras, d):
    out = []
    for p in paras:
        if isinstance(p, str):
            p = {"runs": [p]}
        elif isinstance(p, list):
            p = {"runs": p}
        runs = []
        for r in p["runs"]:
            text, o = (r, {}) if isinstance(r, str) else r
            runs.append((text, {"size": d["size"], "bold": d["bold"], "color": d["color"], **o}))
        out.append({"align": d["align"], "before": 0, "after": 0, "spacing": d["spacing"],
                    **{k: v for k, v in p.items() if k != "runs"}, "runs": runs})
    return out


ALIGN = {"l": PP_ALIGN.LEFT, "c": PP_ALIGN.CENTER, "r": PP_ALIGN.RIGHT}
ANCHOR = {"t": MSO_ANCHOR.TOP, "m": MSO_ANCHOR.MIDDLE, "b": MSO_ANCHOR.BOTTOM}


def _check(where: str, paras, inner_w: float, inner_h: float):
    total_h = 0.0
    for p in paras:
        w = sum(text_w(t, o["size"], o["bold"]) for t, o in p["runs"])
        size = max(o["size"] for _, o in p["runs"])
        total_h += size * LINE_H * p["spacing"] / 72 + (p["before"] + p["after"]) / 72
        text = "".join(t for t, _ in p["runs"])
        if w > inner_w * WIDTH_SLACK:
            PROBLEMS.append(f"{where}: 폭 넘침 {w:.2f}in > {inner_w * WIDTH_SLACK:.2f}in — {text!r}")
    if total_h > inner_h + 0.01:
        PROBLEMS.append(f"{where}: 높이 넘침 {total_h:.2f}in > {inner_h:.2f}in")
    CHECKED.append(where)


def _write(tf, paras):
    for i, p in enumerate(paras):
        para = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        para.alignment = ALIGN[p["align"]]
        para.line_spacing = p["spacing"]
        if p["before"]:
            para.space_before = Pt(p["before"])
        if p["after"]:
            para.space_after = Pt(p["after"])
        for text, o in p["runs"]:
            r = para.add_run()
            r.text = text
            style_run(r, o["size"], o["bold"], o["color"], o.get("hl"), o.get("italic", False))


class Deck:
    def __init__(self, texts: dict[int, SlideText]):
        self.T = texts
        self.prs = Presentation()
        self.prs.slide_width, self.prs.slide_height = I(SLIDE_W), I(SLIDE_H)
        self._theme()
        self.layout = self._layouts()
        self.n = 0

    # 테마: 색·글꼴을 앱 팔레트와 Noto Sans KR로
    def _theme(self):
        master = self.prs.slide_master
        theme = master.part.part_related_by(RT.THEME)
        root = etree.fromstring(theme.blob)
        ns = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main"}
        root.set("name", "LociPass")
        scheme = root.find(".//a:clrScheme", ns)
        scheme.set("name", "LociPass")
        colors = {"dk1": INK, "lt1": CARD, "dk2": SUB, "lt2": PAPER, "accent1": PEN, "accent2": HL, "accent3": HOT,
                  "accent4": OK, "accent5": PEN_LIGHT, "accent6": LINE, "hlink": PEN, "folHlink": SUB}
        for name, hexv in colors.items():
            el = scheme.find(f"a:{name}", ns)
            for c in list(el):
                el.remove(c)
            etree.SubElement(el, qn("a:srgbClr"), val=hexv)
        fs = root.find(".//a:fontScheme", ns)
        fs.set("name", "LociPass")
        for kind in ("a:majorFont", "a:minorFont"):
            el = fs.find(kind, ns)
            for tag in ("a:latin", "a:ea", "a:cs"):
                el.find(tag, ns).set("typeface", FONT)
            for f in el.findall("a:font", ns):
                if f.get("script") == "Hang":
                    f.set("typeface", FONT)
        blob = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)
        if hasattr(theme, "_element"):
            theme._element = etree.fromstring(blob)
        else:
            theme._blob = blob
        # 마스터 글자 규격: 제목 28pt 굵게, 본문 16pt
        tx = master._element.find(qn("p:txStyles"))
        t1 = tx.find(qn("p:titleStyle")).find(qn("a:lvl1pPr")).find(qn("a:defRPr"))
        t1.set("sz", str(TITLE_PT * 100))
        t1.set("b", "1")
        body = tx.find(qn("p:bodyStyle"))
        for lvl, sz in (("a:lvl1pPr", 16), ("a:lvl2pPr", 14), ("a:lvl3pPr", 12)):
            el = body.find(qn(lvl))
            if el is not None:
                el.find(qn("a:defRPr")).set("sz", str(sz * 100))
        master.background.fill.solid()
        master.background.fill.fore_color.rgb = RGB(PAPER)

    def _layouts(self):
        prs = self.prs
        keep = None
        for layout in list(prs.slide_layouts):
            if layout.name == "Title Only":
                keep = layout
        for layout in list(prs.slide_layouts):
            if layout is not keep and layout.name != "Blank":
                prs.slide_layouts.remove(layout)
        # 4:3 기본 틀의 자리표시자를 16:9 폭으로 넓힌다
        sx = SLIDE_W / 10.0
        for holder in [prs.slide_master, *prs.slide_layouts]:
            for shp in holder.placeholders:
                shp.left, shp.width = Emu(int(shp.left * sx)), Emu(int(shp.width * sx))
        t = keep.placeholders[0]
        t.left, t.top, t.width, t.height = I(MX), I(0.42), I(CW), I(0.62)
        return keep

    # ── 슬라이드 ──
    def slide(self, dark=False):
        self.n += 1
        s = self.prs.slides.add_slide(self.layout)
        st = self.T[self.n]
        if st.title != EXACT_TITLES[self.n - 1]:
            raise SystemExit(f"{self.n}장 제목이 명세와 다릅니다: {st.title!r} ≠ {EXACT_TITLES[self.n - 1]!r}")
        if dark:
            s.background.fill.solid()
            s.background.fill.fore_color.rgb = RGB(INK)
        notes = st.notes
        sentences = [x for x in re.split(r"(?<=[.?!])\s+", notes) if x.strip()]
        if not 3 <= len(sentences) <= 5:
            PROBLEMS.append(f"{self.n}장 노트: {len(sentences)}문장(3~5문장이어야 함)")
        s.notes_slide.notes_text_frame.text = notes
        return s, st

    def title(self, s, text, x=MX, y=0.42, w=CW, h=0.62, color=INK):
        t = s.shapes.title
        t.left, t.top, t.width, t.height = I(x), I(y), I(w), I(h)
        tf = t.text_frame
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
        tf.word_wrap = True
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        paras = _norm([text], {"size": TITLE_PT, "bold": True, "color": color, "align": "l", "spacing": 1.0})
        _check(f"{self.n}장 제목", paras, w, h)
        _write(tf, paras)

    def text(self, s, x, y, w, h, paras, *, size=BODY_PT, bold=False, color=INK, align="l", anchor="t",
             ins=(0, 0, 0, 0), spacing=1.0, name=None):
        paras = _norm(paras, {"size": size, "bold": bold, "color": color, "align": align, "spacing": spacing})
        label = name or "".join(t for t, _ in paras[0]["runs"])[:18]
        _check(f"{self.n}장 「{label}」", paras, w - ins[0] - ins[2], h - ins[1] - ins[3])
        shp = s.shapes.add_textbox(I(x), I(y), I(w), I(h))
        tf = shp.text_frame
        tf.word_wrap = True
        tf.auto_size = MSO_AUTO_SIZE.NONE
        tf.margin_left, tf.margin_top, tf.margin_right, tf.margin_bottom = (I(v) for v in ins)
        tf.vertical_anchor = ANCHOR[anchor]
        _write(tf, paras)
        if name:
            shp.name = name
        return shp

    def box(self, s, x, y, w, h, fill=None, line=None, lw=1.0, radius=None, dash=None, shadow=False,
            shape=None, name=None):
        kind = shape or (MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE)
        b = s.shapes.add_shape(kind, I(x), I(y), I(w), I(h))
        _nostyle(b)
        if radius and kind == MSO_SHAPE.ROUNDED_RECTANGLE:
            b.adjustments[0] = min(0.5, radius / min(w, h))
        if fill:
            b.fill.solid()
            b.fill.fore_color.rgb = RGB(fill)
        else:
            b.fill.background()
        if line:
            b.line.color.rgb = RGB(line)
            b.line.width = Pt(lw)
            if dash:
                b.line.dash_style = dash
        else:
            b.line.fill.background()
        if shadow:
            _shadow(b)
        if name:
            b.name = name
        return b

    def circle(self, s, cx, cy, d, fill=None, line=None, lw=1.0, dash=None, label=None, size=14,
               color=WHITE, name=None):
        c = self.box(s, cx - d / 2, cy - d / 2, d, d, fill=fill, line=line, lw=lw, dash=dash,
                     shape=MSO_SHAPE.OVAL, name=name)
        if label is not None:
            self.text(s, cx - 0.6, cy - d / 2, 1.2, d, [label], size=size, bold=True, color=color,
                      align="c", anchor="m", name=f"번호 {label}")
        return c

    def line(self, s, x1, y1, x2, y2, color=PEN, w=1.75, dash=None, head=False, name=None):
        c = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, I(x1), I(y1), I(x2), I(y2))
        _nostyle(c)
        c.line.color.rgb = RGB(color)
        c.line.width = Pt(w)
        if dash:
            c.line.dash_style = dash
        if head:
            ln = c._element.spPr.get_or_add_ln()
            etree.SubElement(ln, qn("a:tailEnd"), type="triangle", w="med", len="med")
        if name:
            c.name = name
        return c

    def pic(self, s, path, x, y, w=None, h=None, radius=None, border=None, bw=1.0, shadow=False, rot=0.0, alt=""):
        p = s.shapes.add_picture(str(path), I(x), I(y), I(w) if w else None, I(h) if h else None)
        if radius:
            p.auto_shape_type = MSO_SHAPE.ROUNDED_RECTANGLE
            geom = p._element.spPr.find(qn("a:prstGeom"))
            av = geom.find(qn("a:avLst"))
            if av is None:
                av = etree.SubElement(geom, qn("a:avLst"))
            pw, ph = p.width / EMU_IN, p.height / EMU_IN
            etree.SubElement(av, qn("a:gd"), name="adj", fmla=f"val {int(min(0.5, radius / min(pw, ph)) * 100000)}")
        if border:
            p.line.color.rgb = RGB(border)
            p.line.width = Pt(bw)
        if shadow:
            _shadow(p)
        if rot:
            p.rotation = rot
        p._element.nvPicPr.cNvPr.set("descr", alt)
        return p

    def table(self, s, x, y, col_w, row_h, cells, name=None):
        """cells[r][c] = dict(paras=[...], fill=hex, size=, bold=, color=, anchor=)"""
        gf = s.shapes.add_table(len(row_h), len(col_w), I(x), I(y), I(sum(col_w)), I(sum(row_h)))
        if name:
            gf.name = name
        tbl = gf.table
        tblPr = tbl._tbl.tblPr
        tblPr.set("firstRow", "0")
        tblPr.set("bandRow", "0")
        sid = tblPr.find(qn("a:tableStyleId"))
        if sid is None:
            sid = etree.SubElement(tblPr, qn("a:tableStyleId"))
        sid.text = "{2D5ABB26-0587-4C30-8999-92F81FD0307C}"  # 스타일 없음, 격자 없음
        for j, wj in enumerate(col_w):
            tbl.columns[j].width = I(wj)
        for i, hi in enumerate(row_h):
            tbl.rows[i].height = I(hi)
        for i, row in enumerate(cells):
            for j, spec in enumerate(row):
                cell = tbl.cell(i, j)
                ml, mt, mr, mb = spec.get("ins", (0.16, 0.06, 0.16, 0.06))
                cell.margin_left, cell.margin_top, cell.margin_right, cell.margin_bottom = I(ml), I(mt), I(mr), I(mb)
                cell.vertical_anchor = ANCHOR[spec.get("anchor", "m")]
                cell.fill.solid()
                cell.fill.fore_color.rgb = RGB(spec.get("fill", CARD))
                paras = _norm(spec["paras"], {"size": spec.get("size", BODY_PT), "bold": spec.get("bold", False),
                                              "color": spec.get("color", INK), "align": spec.get("align", "l"),
                                              "spacing": 1.0})
                _check(f"{self.n}장 표 {i + 1}행 {j + 1}열", paras, col_w[j] - ml - mr, row_h[i] - mt - mb)
                tf = cell.text_frame
                tf.word_wrap = True
                _write(tf, paras)
                if spec.get("bottom"):
                    _cell_border(cell, "a:lnB", spec["bottom"], spec.get("bottom_w", 1.0))
        return gf

    # ── 반복 요소 ──
    def logo(self, s, x, y, size):
        u = size / 40.0
        self.box(s, x + 2 * u, y + 2 * u, 36 * u, 36 * u, fill=PEN, radius=10 * u, name="로고")
        fb = s.shapes.build_freeform(11, 29, scale=u * EMU_IN)
        fb.add_line_segments([(11, 15), (20, 9), (29, 15), (29, 29)], close=True)
        house = fb.convert_to_shape(I(x), I(y))
        _nostyle(house)
        house.fill.solid()
        house.fill.fore_color.rgb = RGB(WHITE)
        house.line.fill.background()
        house.name = "로고 집"
        self.box(s, x + 17 * u, y + 20 * u, 6 * u, 9 * u, fill=HL, radius=1 * u, name="로고 문")

    def footer(self, s):
        self.logo(s, MX, 6.9, 0.26)
        self.text(s, MX + 0.34, 6.9, 5.2, 0.26,
                  [[("로키패스", {"bold": True}), ("  기억의 궁전 자격증 암기 트레이너", {})]],
                  size=11, color=SUB, anchor="m", name="바닥글")

    def route(self, s, dark=False):
        """오른쪽 아래 10개 점 = 기억의 궁전 경로 + 쪽 번호"""
        xs = [10.35 + i * 0.25 for i in range(10)]
        y = 7.03
        self.line(s, xs[0], y, xs[-1], y, color=DARK_LINE if dark else LINE, w=1.5,
                  dash=MSO_LINE_DASH_STYLE.ROUND_DOT, name="경로 점선")
        for i, x in enumerate(xs, start=1):
            if i == self.n:
                self.circle(s, x, y, 0.3, fill=HL if dark else PEN, label=str(i), size=10,
                            color=INK if dark else WHITE, name=f"쪽 {i}")
            else:
                done = i < self.n
                fill = (PEN_LIGHT if done else DARK_LINE) if dark else (PEN_SOFT if done else LINE)
                self.circle(s, x, y, 0.11, fill=fill, name=f"경로 {i}")

    def chip(self, s, x, y, text, fill, color, size=12, h=0.3, pad=0.14, bold=True, name=None):
        w = text_w(text, size, bold) / WIDTH_SLACK + 2 * pad + 0.02
        self.box(s, x, y, w, h, fill=fill, radius=h / 2, name=name or f"칩 {text}")
        self.text(s, x, y, w, h, [text], size=size, bold=bold, color=color, align="c", anchor="m",
                  name=name or f"칩 {text}")
        return w

    def lead(self, s, text):
        self.text(s, MX, 1.08, CW, 0.36, [text], color=SUB, name="리드")


def _cell_border(cell, tag, color, w_pt):
    tcPr = cell._tc.get_or_add_tcPr()
    order = [qn("a:lnL"), qn("a:lnR"), qn("a:lnT"), qn("a:lnB")]
    for old in tcPr.findall(qn(tag)):
        tcPr.remove(old)
    ln = tcPr.makeelement(qn(tag), {"w": str(int(w_pt * 12700)), "cap": "flat", "cmpd": "sng", "algn": "ctr"})
    sf = etree.SubElement(ln, qn("a:solidFill"))
    etree.SubElement(sf, qn("a:srgbClr"), val=color)
    etree.SubElement(ln, qn("a:prstDash"), val="solid")
    idx = 0
    for k, child in enumerate(tcPr):
        if child.tag in order[: order.index(qn(tag))]:
            idx = k + 1
    tcPr.insert(idx, ln)


# ───────────────────────── 그림 준비 ─────────────────────────
CROPS = {
    "s4-palace": ("04-new-palace.png", (615, 45, 2715, 1095)),
    "s4-walk": ("07-walk.png", (615, 390, 2715, 1440)),
    "s6-source": ("02-new-source.png", (620, 392, 1880, 1222)),
    "s6-button": ("02-new-source.png", (1890, 1218, 2714, 1334)),
    "s6-card1": ("05-cards-front.png", (632, 634, 1303, 1455)),
    "s6-card2": ("05-cards-front.png", (1336, 634, 2007, 1455)),
    "s6-card3": ("05-cards-front.png", (2040, 634, 2711, 1455)),
    "s8-plan": ("11-plan.png", (636, 416, 1804, 1400)),
    "s8-calendar": ("17-calendar.png", (0, 130, 2560, 1135)),
    "s7-walk": ("14-mobile-walk-osi.png", None),
    "s7-quiz": ("15-mobile-quiz.png", None),
    "s7-wrong": ("16-mobile-wrong.png", None),
}


def prepare_images() -> dict[str, Path]:
    CACHE.mkdir(parents=True, exist_ok=True)
    out = {}
    for key, (src, box) in CROPS.items():
        path = IMG / src
        if not path.exists():
            raise SystemExit(f"{path} 가 없습니다. 먼저 npm run shots 를 실행하세요.")
        dst = CACHE / f"{key}.png"
        im = Image.open(path).convert("RGB")
        if box:
            im = im.crop(box)
        if im.width > 1800:
            im = im.resize((1800, round(im.height * 1800 / im.width)), Image.LANCZOS)
        im.save(dst, optimize=True)
        out[key] = dst
    qr = CACHE / "qr.png"
    subprocess.run([sys.executable, str(ROOT / "scripts" / "lib" / "make_qr.py"), URL, str(qr)], check=True,
                   stdout=subprocess.DEVNULL)
    out["qr"] = qr
    return out


def aspect(path: Path) -> float:
    with Image.open(path) as im:
        return im.width / im.height


# ───────────────────────── 슬라이드 10장 ─────────────────────────
def s1(D: Deck, P):
    s, t = D.slide(dark=True)
    brand = t.parts("브랜드")
    D.logo(s, MX, 0.55, 0.52)
    D.text(s, MX + 0.66, 0.55, 5.0, 0.52, [[(brand[0], {"size": 20, "bold": True}), ("  " + brand[1], {"size": 14, "color": MUTE})]],
           color=WHITE, anchor="m", name="브랜드")
    D.text(s, MX, 1.5, CW, 0.32, [t.get("공모전")], size=14, color=MUTE, name="공모전")
    D.title(s, t.title, y=1.86, color=WHITE)
    D.text(s, MX, 2.62, CW, 0.36, [[("작품명   ", {"size": 14, "bold": True, "color": MUTE}), (t.get("작품명"), {})]],
           color=WHITE, name="작품명")
    intro = t.parts("한 줄 소개")
    D.text(s, MX, 3.06, CW, 0.36, [[(intro[0] + " ", {}), (intro[1], {"bold": True, "color": HL})]],
           color=WHITE, name="한 줄 소개")
    D.text(s, MX, 3.5, CW, 0.32, [t.get("출품")], size=14, color=MUTE, name="출품")
    # 경로: 외울 목록 = 집 안을 걷는 길
    names, items = t.parts("경로"), t.parts("목록")
    xs = [1.45, 4.05, 6.65, 9.25, 11.85]
    ys = [5.5, 5.18, 5.5, 5.18, 5.5]
    D.text(s, MX, 4.08, 6.0, 0.32, [t.get("경로 설명")], size=14, color=MUTE, name="경로 설명")
    for i in range(4):
        D.line(s, xs[i], ys[i], xs[i + 1], ys[i + 1], color=PEN_LIGHT, w=2.5, dash=MSO_LINE_DASH_STYLE.DASH,
               name=f"길 {i + 1}")
    for i, (x, y) in enumerate(zip(xs, ys)):
        D.circle(s, x, y, 0.62, fill=PEN, label=str(i + 1), size=20, name=f"지점 {i + 1}")
        D.text(s, x - 1.2, y - 0.31 - 0.44, 2.4, 0.36, [names[i]], bold=True, color=WHITE, align="c",
               name=f"지점 이름 {i + 1}")
        w = text_w(items[i], 14, True) / WIDTH_SLACK + 0.36
        D.box(s, x - w / 2, y + 0.31 + 0.14, w, 0.36, fill=HL, radius=0.18, name=f"목록 칩 {i + 1}")
        D.text(s, x - w / 2, y + 0.31 + 0.14, w, 0.36, [items[i]], size=14, bold=True, align="c", anchor="m",
               name=f"목록 {i + 1}")
    D.text(s, MX, 6.88, 7.0, 0.3, [t.get("주소")], size=12, color=MUTE, name="배포 주소")
    D.route(s, dark=True)


def s2(D: Deck, P):
    s, t = D.slide()
    D.title(s, t.title)
    D.lead(s, t.get("리드"))
    # 왼쪽: 외운 목록 5개 중 3개만
    D.box(s, MX, 1.68, 6.2, 4.82, fill=CARD, line=LINE, radius=0.16, shadow=True, name="목록 카드")
    D.text(s, MX + 0.32, 1.9, 4.2, 0.32, [t.get("목록 제목")], size=14, bold=True, color=SUB, name="목록 제목")
    items = t.parts("목록")
    y0 = 2.42
    for i, item in enumerate(items):
        y = y0 + i * 0.74
        cy = y + 0.25
        if item == "?":
            D.circle(s, MX + 0.57, cy, 0.46, line=HOT, lw=1.75, dash=MSO_LINE_DASH_STYLE.DASH, label=str(i + 1),
                     size=16, color=HOT, name=f"빈칸 번호 {i + 1}")
            D.box(s, MX + 1.0, y, 1.9, 0.5, fill=HOT_TINT, line=HOT, lw=1.25, radius=0.1,
                  dash=MSO_LINE_DASH_STYLE.DASH, name=f"빈칸 {i + 1}")
            D.text(s, MX + 1.0, y, 1.9, 0.5, ["?  ?  ?"], bold=True, color=HOT, align="c", anchor="m", name=f"빈칸 글자 {i + 1}")
            D.text(s, MX + 3.05, y, 1.6, 0.5, [t.get("증발 표시")], size=12, color=HOT, anchor="m", name=f"증발 {i + 1}")
        else:
            D.circle(s, MX + 0.57, cy, 0.46, fill=INK, label=str(i + 1), size=16, name=f"떠오름 번호 {i + 1}")
            D.text(s, MX + 1.0, y, 3.0, 0.5, [item], anchor="m", name=f"떠오름 {i + 1}")
            D.text(s, MX + 3.9, y, 0.5, 0.5, ["✓"], bold=True, color=OK, align="c", anchor="m", name=f"체크 {i + 1}")
    result = t.parts("결과")
    D.text(s, MX + 4.4, 2.92, 1.7, 1.05, [result[0]], size=48, bold=True, color=HOT, align="c", anchor="m", name="3/5")
    D.text(s, MX + 4.4, 3.92, 1.7, 0.6, [result[1]], size=12, color=SUB, align="c", name="결과 설명")
    # 오른쪽: 원인 — 재인 vs 인출
    x = 7.15
    w = SLIDE_W - MX - x
    D.text(s, x, 1.68, w, 0.36, [t.get("원인 제목")], bold=True, name="원인 제목")
    for k, (key, fill, accent) in enumerate((("재인", PAPER2, SUB), ("인출", PEN_TINT, PEN))):
        head, body = t.parts(key)
        y = 2.2 + k * 1.72
        D.box(s, x, y, w, 1.56, fill=fill, radius=0.14, name=f"{key} 카드")
        D.text(s, x + 0.3, y + 0.2, w - 0.6, 0.32, [head], size=14, bold=True, color=accent, name=f"{key} 제목")
        D.text(s, x + 0.3, y + 0.58, w - 0.6, 0.8, lines(body), name=f"{key} 설명")
    c = t.parts("결론")
    D.text(s, x, 5.74, w, 0.76, [c[0], [(c[1], {"hl": HL}), (" " + c[2], {})]], bold=True, name="결론")
    D.footer(s)
    D.route(s)


def s3(D: Deck, P):
    s, t = D.slide()
    D.title(s, t.title)
    D.lead(s, t.get("리드"))
    head = t.parts("표 머리")
    rows = [t.parts("행", v) for v in t.all("행")]
    col_w = [2.0, 4.73, CW - 6.73]
    cells = [[
        {"paras": [head[0]], "fill": PAPER2, "bold": True, "size": 14, "color": SUB, "bottom": LINE},
        {"paras": [head[1]], "fill": PAPER2, "bold": True, "bottom": LINE},
        {"paras": [head[2]], "fill": PEN, "bold": True, "color": WHITE, "bottom": PEN},
    ]]
    for r in rows:
        a, b = lines(r[1]), lines(r[2])
        cells.append([
            {"paras": [r[0]], "fill": PAPER, "bold": True, "bottom": LINE},
            {"paras": [a[0], [(a[1], {"size": 14, "color": SUB})]], "fill": CARD, "bottom": LINE},
            {"paras": [[(b[0], {"bold": True})], [(b[1], {"size": 14, "color": SUB})]], "fill": PEN_TINT, "bottom": LINE},
        ])
    D.table(s, MX, 1.7, col_w, [0.56, 1.06, 1.06, 1.06], cells, name="비교표")
    one = t.parts("한 줄")
    D.box(s, MX, 5.78, CW, 0.74, fill=CARD, line=LINE, radius=0.14, name="차별점 상자")
    cw = D.chip(s, MX + 0.25, 5.98, "차별점", PEN, WHITE, size=12, h=0.34)
    D.text(s, MX + 0.25 + cw + 0.2, 5.78, CW - cw - 0.7, 0.74, [[(one[0] + " ", {}), (one[1], {"hl": HL})]],
           bold=True, anchor="m", name="차별점")
    D.footer(s)
    D.route(s)


def s4(D: Deck, P):
    s, t = D.slide()
    D.title(s, t.title)
    D.lead(s, t.get("리드"))
    steps, feats = t.parts("단계"), t.parts("기능")
    D.text(s, MX, 1.6, 3.6, 0.3, [t.get("단계 제목")], size=14, bold=True, color=SUB, name="단계 제목")
    D.text(s, 4.95, 1.6, 3.3, 0.3, [t.get("기능 제목")], size=14, bold=True, color=SUB, name="기능 제목")
    ys = [1.98 + i * 0.8 for i in range(5)]
    for i, (y, step) in enumerate(zip(ys, steps)):
        D.box(s, MX, y, 3.72, 0.7, fill=CARD, line=LINE, radius=0.35, name=f"단계 {i + 1}")
        D.circle(s, MX + 0.36, y + 0.35, 0.46, fill=PEN, label=str(i + 1), size=16, name=f"단계 번호 {i + 1}")
        D.text(s, MX + 0.72, y, 2.92, 0.7, [step], anchor="m", name=f"단계 글 {i + 1}")
        D.line(s, MX + 3.78, y + 0.35, 4.9, y + 0.35, color=PEN, w=1.75, head=True, name=f"연결 {i + 1}")
    spans = [(0, 1), (2, 2), (3, 3), (4, 4)]
    for k, (a, b) in enumerate(spans):
        y, h = ys[a], ys[b] + 0.7 - ys[a]
        D.box(s, 4.95, y, 3.3, h, fill=PEN_TINT, line=PEN, lw=1.25, radius=0.12, name=f"기능 {k + 1} 상자")
        D.text(s, 4.95, y, 3.3, h, [[(f"기능 {k + 1}", {"size": 12, "color": PEN})], [(feats[k], {"bold": True})]],
               anchor="m", ins=(0.18, 0.04, 0.12, 0.04), name=f"기능 {k + 1}")
    f5 = t.parts("기능5")
    D.box(s, MX, 6.0, 8.25 - MX, 0.6, fill=INK, radius=0.12, name="기능 5 띠")
    cw = D.chip(s, MX + 0.2, 6.14, f5[0], HL, INK, size=12, h=0.32)
    D.text(s, MX + 0.2 + cw + 0.18, 6.0, 8.25 - MX - cw - 0.5, 0.6, [f5[1]], color=WHITE, anchor="m", name="기능 5")
    # 오른쪽: 화면 2장
    x, w = 8.55, SLIDE_W - MX - 8.55
    h = w / aspect(P["s4-palace"])
    D.pic(s, P["s4-palace"], x, 1.62, w, h, radius=0.1, border=LINE, shadow=True, alt="지점 배정 화면")
    D.text(s, x, 1.62 + h + 0.06, w, 0.27, [t.get("화면1")], size=12, color=SUB, name="화면1 설명")
    y2 = 1.62 + h + 0.48
    h2 = w / aspect(P["s4-walk"])
    D.pic(s, P["s4-walk"], x, y2, w, h2, radius=0.1, border=LINE, shadow=True, alt="걷기 화면")
    D.text(s, x, y2 + h2 + 0.06, w, 0.27, [t.get("화면2")], size=12, color=SUB, name="화면2 설명")
    D.footer(s)
    D.route(s)


def s5(D: Deck, P):
    s, t = D.slide()
    D.title(s, t.title)
    D.lead(s, t.get("리드"))
    cards = [t.parts("카드", v) for v in t.all("카드")]
    gap = 0.3
    w = (CW - 2 * gap) / 3
    for k, (kicker, big, unit, desc, reflect) in enumerate(cards):
        x, y = MX + k * (w + gap), 1.66
        D.box(s, x, y, w, 4.18, fill=CARD, line=LINE, radius=0.16, shadow=True, name=f"근거 카드 {k + 1}")
        ix, iw = x + 0.3, w - 0.6
        D.text(s, ix, y + 0.26, iw, 0.3, [kicker], size=14, bold=True, color=SUB, name=f"연구 {k + 1}")
        D.text(s, ix, y + 0.58, iw, 0.92, [big], size=44, bold=True, color=PEN, anchor="m", name=f"숫자 {k + 1}")
        D.text(s, ix, y + 1.5, iw, 0.36, [unit], bold=True, name=f"결과 {k + 1}")
        D.text(s, ix, y + 1.92, iw, 0.64, lines(desc), size=14, color=SUB, name=f"조건 {k + 1}")
        D.line(s, ix, y + 2.72, ix + iw, y + 2.72, color=LINE, w=1.0, dash=MSO_LINE_DASH_STYLE.DASH, name=f"구분선 {k + 1}")
        D.chip(s, ix, y + 2.88, t.get("반영 표시"), OK_TINT, OK, size=12, h=0.3)
        D.text(s, ix, y + 3.27, iw, 0.66, lines(reflect), size=14, name=f"앱 반영 {k + 1}")
    D.text(s, MX, 6.14, CW, 0.5, lines(t.get("각주")), size=10.5, color=SUB, name="각주")
    D.footer(s)
    D.route(s)


def s6(D: Deck, P):
    s, t = D.slide()
    D.title(s, t.title)
    D.lead(s, t.get("리드"))
    # 왼쪽: 붙여넣기 화면
    cw_, gap = 2.38, 0.16
    ch = cw_ / aspect(P["s6-card1"])
    cy = 1.8
    w1 = 3.65
    h1 = w1 / aspect(P["s6-source"])
    y1 = cy + (ch - h1) / 2 - 0.1
    D.pic(s, P["s6-source"], MX, y1, w1, h1, radius=0.1, border=LINE, shadow=True, alt="자료 붙여넣기 화면")
    bw = 2.0
    bh = bw / aspect(P["s6-button"])
    D.pic(s, P["s6-button"], MX + w1 - bw + 0.22, y1 + h1 - bh + 0.18, bw, bh, radius=0.08, shadow=True,
          alt="분해하기 버튼")
    # 오른쪽: 장면 카드 3장(확대)
    x0 = SLIDE_W - MX - (3 * cw_ + 2 * gap)
    for k, rot in enumerate((-2.5, 0.0, 2.5)):
        D.pic(s, P[f"s6-card{k + 1}"], x0 + k * (cw_ + gap), cy, cw_, ch, radius=0.12, shadow=True, rot=rot,
              alt=f"장면 카드 {k + 1}")
    # 화살표
    mid = y1 + h1 / 2
    D.box(s, MX + w1 + 0.36, mid - 0.24, x0 - (MX + w1) - 0.5, 0.48, fill=PEN, shape=MSO_SHAPE.RIGHT_ARROW, name="장면 만들기 화살표")
    # 설명
    a, b = t.parts("붙여넣기"), t.parts("카드")
    ty = max(y1 + h1 + 0.18, cy + ch) + 0.22
    D.text(s, MX, ty, w1, 0.36, [a[0]], bold=True, name="붙여넣기 설명")
    D.text(s, MX, ty + 0.38, w1, 0.32, [a[1]], size=14, color=SUB, name="붙여넣기 보충")
    D.text(s, x0, ty, SLIDE_W - MX - x0, 0.36, [b[0]], bold=True, name="카드 설명")
    D.text(s, x0, ty + 0.38, SLIDE_W - MX - x0, 0.32, [b[1]], size=14, color=SUB, name="카드 보충")
    # 방식 칩 3개
    y = 6.12
    x = MX
    for k, part in enumerate(t.parts("방식")):
        fill, color = ((PAPER2, INK), (PEN_TINT, PEN), (HL_TINT, INK))[k % 3]
        x += D.chip(s, x, y, part, fill, color, size=14, h=0.4, pad=0.2, bold=False) + 0.16
    D.footer(s)
    D.route(s)


def s7(D: Deck, P):
    s, t = D.slide()
    D.title(s, t.title)
    D.lead(s, t.get("리드"))
    screens = [t.parts("화면", v) for v in t.all("화면")]
    arrows = t.parts("화살표")
    col = 3.5
    gap = (CW - 3 * col) / 2
    h = 4.2
    w = h * aspect(P["s7-walk"])
    centers = [MX + col / 2 + k * (col + gap) for k in range(3)]
    top = 1.64
    for k, key in enumerate(("s7-walk", "s7-quiz", "s7-wrong")):
        cx = centers[k]
        D.pic(s, P[key], cx - w / 2, top, w, h, radius=0.16, border=INK, bw=2.5, shadow=True, alt=screens[k][0] + " 화면")
        D.text(s, cx - col / 2, top + h + 0.14, col, 0.36, [screens[k][0]], bold=True, align="c", name=f"화면 제목 {k + 1}")
        D.text(s, cx - col / 2, top + h + 0.5, col, 0.32, [screens[k][1]], size=14, color=SUB, align="c",
               name=f"화면 설명 {k + 1}")
    for k in range(2):
        x1, x2 = centers[k] + w / 2 + 0.18, centers[k + 1] - w / 2 - 0.18
        y = top + h / 2
        color = PEN if k == 0 else HOT
        D.line(s, x1, y, x2, y, color=color, w=2.5, head=True, name=f"흐름 화살표 {k + 1}")
        D.text(s, x1 - 0.1, y - 0.46, x2 - x1 + 0.2, 0.32, [arrows[k]], size=14, bold=True, color=color, align="c",
               name=f"흐름 {k + 1}")
    D.footer(s)
    D.route(s)


def s8(D: Deck, P):
    s, t = D.slide()
    D.title(s, t.title)
    D.lead(s, t.get("리드"))
    labels, dates = t.parts("타임라인"), t.parts("날짜")
    xs = [0.95, 2.75, 4.55, 6.35, 8.15, 9.95, 12.2]
    y = 2.32
    D.line(s, xs[0], y, xs[5], y, color=PEN_SOFT, w=3.0, name="복습 선")
    D.line(s, xs[5], y, xs[6], y, color=LINE, w=3.0, dash=MSO_LINE_DASH_STYLE.DASH, name="시험까지")
    for i, x in enumerate(xs):
        color = HOT if i == 6 else (INK if i == 0 else INK)
        D.text(s, x - 0.85, 1.62, 1.7, 0.32, [labels[i]], size=14, bold=True, color=color, align="c", name=f"시점 {i}")
        D.text(s, x - 0.85, 2.64, 1.7, 0.3, [dates[i]], size=12, color=HOT if i == 6 else SUB, align="c", name=f"날짜 {i}")
        if i == 0:
            D.circle(s, x, y, 0.26, fill=INK, name="학습 시점")
        elif i == 6:
            D.circle(s, x, y, 0.44, fill=HOT, label="D", size=14, name="시험일")
        else:
            D.circle(s, x, y, 0.44, fill=PEN, label=str(i), size=14, name=f"복습 {i}")
    D.text(s, MX, 3.02, CW, 0.3, [t.get("압축")], size=14, color=SUB, name="압축 설명")
    # 아래: 일정 화면 → .ics → 캘린더
    top, h = 3.9, 2.78
    w1 = h * aspect(P["s8-plan"])
    D.chip(s, MX, top - 0.38, "① " + t.get("화면"), PAPER2, INK, size=12, h=0.3)
    D.pic(s, P["s8-plan"], MX, top, w1, h, radius=0.1, border=LINE, shadow=True, alt="일정 탭 화면")
    w2 = h * aspect(P["s8-calendar"])
    x2 = SLIDE_W - MX - w2
    D.chip(s, x2, top - 0.38, "③ " + t.get("달력"), PAPER2, INK, size=12, h=0.3)
    D.pic(s, P["s8-calendar"], x2, top, w2, h, radius=0.1, border=LINE, shadow=True, alt="캘린더에 들어간 모습(예시)")
    ax1, ax2 = MX + w1 + 0.15, x2 - 0.15
    D.box(s, ax1, top + h / 2 - 0.22, ax2 - ax1, 0.44, fill=PEN, shape=MSO_SHAPE.RIGHT_ARROW, name=".ics 화살표")
    D.text(s, ax1 - 0.3, top + h / 2 - 0.66, ax2 - ax1 + 0.6, 0.32, ["② " + t.get("화살표")], size=14, bold=True,
           color=PEN, align="c", name=".ics 설명")
    D.footer(s)
    D.route(s)


def s9(D: Deck, P):
    s, t = D.slide()
    D.title(s, t.title)
    D.lead(s, t.get("리드"))
    head = t.parts("표 머리")
    rows = [t.parts("행", v) for v in t.all("행")]
    col_w = [1.3, 4.9]
    cells = [[{"paras": [head[0]], "fill": INK, "color": WHITE, "bold": True, "size": 14},
              {"paras": [head[1]], "fill": INK, "color": WHITE, "bold": True, "size": 14}]]
    for k, (a, b) in enumerate(rows):
        fill = CARD if k % 2 == 0 else PAPER
        cells.append([{"paras": [a], "fill": fill, "bold": True, "size": 14, "color": SUB, "bottom": LINE},
                      {"paras": [b], "fill": fill, "bottom": LINE}])
    rh = [0.46] + [0.48] * len(rows)
    D.table(s, MX, 1.64, col_w, rh, cells, name="기술 스택 표")
    # 배지: 키 없이도 100% 체험
    by = 1.64 + sum(rh) + 0.28
    D.box(s, MX, by, sum(col_w), 0.74, fill=HL, radius=0.37, name="100% 체험 배지")
    D.text(s, MX, by, sum(col_w), 0.74, [t.get("배지")], size=22, bold=True, align="c", anchor="m", name="100% 체험")
    # 오른쪽: BYOK + 데모 폴백
    f = t.parts("흐름")
    x0 = 7.15
    w = SLIDE_W - MX - x0
    cx = x0 + w / 2
    D.box(s, cx - 1.6, 1.64, 3.2, 0.52, fill=INK, radius=0.26, name="브라우저")
    D.text(s, cx - 1.6, 1.64, 3.2, 0.52, [f[0]], bold=True, color=WHITE, align="c", anchor="m", name="브라우저 글")
    D.line(s, cx, 2.16, cx, 2.44, color=SUB, w=1.5, head=True, name="흐름 1")
    D.box(s, cx - 1.35, 2.46, 2.7, 0.5, fill=HL_TINT, line=HL, lw=1.5, radius=0.25, name="판단")
    D.text(s, cx - 1.35, 2.46, 2.7, 0.5, [f[1]], bold=True, align="c", anchor="m", name="판단 글")
    bw = (w - 0.3) / 2
    for k, (tag, body, fill, accent) in enumerate(((f[2], f[3], OK_TINT, OK), (f[4], f[5], HOT_TINT, HOT))):
        bx = x0 + k * (bw + 0.3)
        D.line(s, cx + (-0.6 if k == 0 else 0.6), 2.96, bx + bw / 2, 3.28, color=accent, w=1.75, head=True,
               name=f"갈래 {k + 1}")
        D.box(s, bx, 3.3, bw, 1.3, fill=fill, radius=0.14, name=f"갈래 상자 {k + 1}")
        D.chip(s, bx + 0.2, 3.46, tag, accent, WHITE, size=12, h=0.3)
        b = lines(body)
        D.text(s, bx + 0.2, 3.86, bw - 0.4, 0.64, [[(b[0], {"bold": True})], [(b[1], {"size": 12, "color": SUB})]],
               size=14, name=f"갈래 글 {k + 1}")
        D.line(s, bx + bw / 2, 4.6, cx + (-0.6 if k == 0 else 0.6), 4.86, color=SUB, w=1.5, head=True, name=f"합류 {k + 1}")
    D.box(s, x0, 4.88, w, 0.5, fill=PEN_TINT, line=PEN, lw=1.25, radius=0.25, name="같은 화면")
    D.text(s, x0, 4.88, w, 0.5, [f[6]], size=14, bold=True, color=PEN, align="c", anchor="m", name="같은 화면 글")
    # 프라이버시 3줄
    D.text(s, x0, 5.56, w, 0.3, [t.get("프라이버시 제목")], size=14, bold=True, color=SUB, name="프라이버시 제목")
    for k, line_text in enumerate(t.parts("프라이버시")):
        yy = 5.89 + k * 0.29
        D.circle(s, x0 + 0.11, yy + 0.15, 0.2, fill=OK, label="✓", size=9, name=f"프라이버시 표시 {k + 1}")
        D.text(s, x0 + 0.32, yy, w - 0.32, 0.3, [line_text], size=14, name=f"프라이버시 {k + 1}")
    D.footer(s)
    D.route(s)


def s10(D: Deck, P):
    s, t = D.slide(dark=True)
    D.title(s, t.title, color=WHITE)
    # QR(배포 URL)
    D.box(s, MX, 1.45, 4.3, 4.3, fill=WHITE, radius=0.22, name="QR 바탕")
    D.pic(s, P["qr"], MX + 0.2, 1.65, 3.9, 3.9, alt=f"배포 주소 QR: {URL}")
    D.text(s, MX, 5.86, 4.6, 0.3, [t.get("주소")], size=12, color=MUTE, name="배포 주소")
    D.text(s, MX, 6.3, 6.0, 0.38, [t.get("맺음")], bold=True, color=HL, name="맺음")
    # 체험 3단계
    x = 5.6
    w = SLIDE_W - MX - x
    D.text(s, x, 1.45, w, 0.36, [t.get("단계 제목")], bold=True, color=HL, name="체험 3단계")
    for k, step in enumerate(t.parts("단계")):
        y = 1.98 + k * 1.12
        a, b = lines(step)
        D.circle(s, x + 0.32, y + 0.36, 0.64, fill=HL, label=str(k + 1), size=20, color=INK, name=f"체험 {k + 1} 번호")
        D.text(s, x + 0.86, y, w - 0.86, 0.4, [a], size=18, bold=True, color=WHITE, name=f"체험 {k + 1}")
        D.text(s, x + 0.86, y + 0.42, w - 0.86, 0.32, [b], size=14, color=MUTE, name=f"체험 {k + 1} 보충")
    q = t.parts("문의")
    D.box(s, x, 5.42, w, 1.0, line=DARK_LINE, lw=1.0, radius=0.14, name="문의 상자")
    D.text(s, x + 0.3, 5.42, w - 0.6, 1.0,
           [[(q[0] + "   ", {"bold": True, "color": MUTE}), (q[1], {})], [(q[2] + "   ", {"bold": True, "color": MUTE}), (q[3], {})]],
           size=14, color=WHITE, anchor="m", name="문의")
    D.route(s, dark=True)


# ───────────────────────── 실행 ─────────────────────────
def to_pdf(pptx: Path) -> Path:
    """LibreOffice로 PDF를 만든다.

    LibreOffice는 PPTX를 열 때 '한글과 영문·숫자 사이 자동 간격'을 켜서 "전날 ," "10 분"처럼 빈칸이 생긴다
    (PowerPoint에는 없는 동작). 그래서 PPTX → ODP로 바꾼 뒤 기본 문단 스타일의 text-autospace를 끄고 PDF로 낸다.
    """
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice:
        raise SystemExit("soffice(LibreOffice)가 없습니다. PDF는 PowerPoint에서 'PDF로 저장'으로 만들 수 있습니다.")
    env = {**os.environ, "SAL_USE_VCLPLUGIN": "svp"}
    with tempfile.TemporaryDirectory(prefix="deck_pdf_") as tmp:
        tmp = Path(tmp)
        profile = f"-env:UserInstallation={(tmp / 'profile').as_uri()}"

        def convert(src: Path, fmt: str) -> Path:
            subprocess.run([soffice, profile, "--headless", "--convert-to", fmt, "--outdir", str(tmp), str(src)],
                           env=env, timeout=240, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            out = tmp / f"{src.stem}.{fmt}"
            if not out.exists():
                raise SystemExit(f"LibreOffice 변환 실패: {src.name} → {fmt}")
            return out

        odp = convert(pptx, "odp")
        fixed = tmp / "deck-fixed" / f"{pptx.stem}.odp"
        fixed.parent.mkdir()
        with zipfile.ZipFile(odp) as zin, zipfile.ZipFile(fixed, "w") as zout:
            for info in zin.infolist():
                data = zin.read(info.filename)
                if info.filename == "styles.xml":
                    data = data.replace(b'text-autospace="ideograph-alpha"', b'text-autospace="none"')
                kind = zipfile.ZIP_STORED if info.filename == "mimetype" else zipfile.ZIP_DEFLATED
                zout.writestr(info, data, compress_type=kind)
        pdf = convert(fixed, "pdf")
        dst = pptx.with_suffix(".pdf")
        shutil.move(str(pdf), dst)
    return dst


def verify_pdf(pdf: Path):
    from pypdf import PdfReader

    pages = len(PdfReader(str(pdf)).pages)
    print(f"{pdf.relative_to(ROOT)}: {pages}쪽, {pdf.stat().st_size / 1e6:.1f}MB")
    if pages != 10:
        raise SystemExit("PDF가 10쪽이 아닙니다")
    if shutil.which("pdftoppm") and shutil.which("zbarimg"):
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(["pdftoppm", "-f", "10", "-l", "10", "-r", "110", "-png", str(pdf), f"{tmp}/p"], check=True)
            png = next(Path(tmp).glob("p*.png"))
            got = subprocess.run(["zbarimg", "--quiet", "--raw", str(png)], capture_output=True, text=True).stdout.strip()
        print(f"10장 QR 판독: {got}")
        if got != URL:
            raise SystemExit(f"QR이 배포 URL로 읽히지 않습니다: {got!r}")
    else:
        print("(zbarimg가 없어 QR 판독은 건너뜀: apt-get install zbar-tools)")


def og_image(pdf: Path):
    """링크 미리보기 그림(public/og.png, 1200×630): 1장에서 주소·쪽 표시줄을 뺀 부분을 쓴다."""
    if not shutil.which("pdftoppm"):
        print("(pdftoppm이 없어 og.png는 건너뜀)")
        return
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["pdftoppm", "-f", "1", "-l", "1", "-png", "-scale-to-x", "1200", "-scale-to-y", "-1",
                        str(pdf), f"{tmp}/p"], check=True)
        slide = Image.open(next(Path(tmp).glob("p*.png"))).convert("RGB")
    w, h = slide.size
    body = slide.crop((0, round(h * 0.035), w, round(h * 0.885)))
    og = Image.new("RGB", (1200, 630), slide.getpixel((4, 4)))
    og.paste(body, (0, (630 - body.height) // 2))
    out = ROOT / "public" / "og.png"
    og.save(out, optimize=True)
    print(f"{out.relative_to(ROOT)}: 1200×630, {out.stat().st_size / 1e3:.0f}KB")


def main():
    texts = parse_deck(DECK_MD.read_text(encoding="utf-8"))
    if sorted(texts) != list(range(1, 11)):
        raise SystemExit(f"docs/deck.md 슬라이드 번호가 1~10이 아닙니다: {sorted(texts)}")
    P = prepare_images()
    D = Deck(texts)
    for build in (s1, s2, s3, s4, s5, s6, s7, s8, s9, s10):
        build(D, P)
    if PROBLEMS:
        print("넘침·규격 문제:", *PROBLEMS, sep="\n  ")
        raise SystemExit(1)
    cp = D.prs.core_properties
    cp.title = "로키패스 — 기억의 궁전 자격증 암기 트레이너 발표자료"
    cp.author = cp.last_modified_by = "로키패스"
    cp.subject = "2026 일상의 편리를 위한 AI서비스개발 공모전"
    cp.language = "ko-KR"
    cp.revision = 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    D.prs.save(OUT)
    print(f"{OUT.relative_to(ROOT)}: {len(D.prs.slides)}장, 글상자·표 칸 {len(CHECKED)}개 넘침 검사 통과, "
          f"{OUT.stat().st_size / 1e6:.1f}MB")
    if "--no-pdf" not in sys.argv:
        pdf = to_pdf(OUT)
        verify_pdf(pdf)
        og_image(pdf)


if __name__ == "__main__":
    main()
