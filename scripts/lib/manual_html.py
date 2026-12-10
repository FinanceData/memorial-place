#!/usr/bin/env python3
"""docs/manual.md → docs/manual.html (인쇄용 A4, 이미지 상대경로).

pandoc(gfm)으로 본문을 HTML로 바꾼 뒤
  - <!-- toc --> 자리에 목차를 넣고
  - '▲'로 시작하는 문단을 그림 설명(cap)으로 표시하고
  - 인쇄 CSS(@page{size:A4;margin:18mm}, Noto Sans KR)를 붙인다.
사용: python3 scripts/lib/manual_html.py docs/manual.md docs/manual.html
"""
import re
import subprocess
import sys

SRC, OUT = sys.argv[1], sys.argv[2]

CSS = """
@page { size: A4; margin: 18mm;
  @top-right { content: "로키패스 사용설명서"; font: 8.5pt "Noto Sans KR", "Noto Sans CJK KR", sans-serif; color: #5C6270; }
  @bottom-center { content: counter(page) " / " counter(pages); font: 8.5pt "Noto Sans KR", "Noto Sans CJK KR", sans-serif; color: #5C6270; }
}
@page :first { @top-right { content: none; } @bottom-center { content: none; } }
:root { --ink:#16181D; --sub:#5C6270; --line:#E7E1D3; --pen:#2946FF; --hl:#FFE24D; --hot:#D6285C; --ok:#0E7C70; --paper:#FFFCF5; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; color: var(--ink); background: #fff;
  font-family: "Noto Sans KR", "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
  font-size: 10.5pt; line-height: 1.68; word-break: keep-all; overflow-wrap: anywhere; }
main { max-width: 174mm; margin: 0 auto; }
h1 { font-size: 30pt; line-height: 1.2; margin: 14mm 0 3mm; font-weight: 800; letter-spacing: -0.5pt; }
h1 + p { font-size: 13pt; color: var(--sub); margin: 0 0 6mm; }
h2 { font-size: 17pt; font-weight: 800; margin: 9mm 0 3mm; padding-top: 3mm; border-top: 2.5pt solid var(--pen);
  break-after: avoid; page-break-after: avoid; }
h2.pb { break-before: page; page-break-before: always; margin-top: 0; }
h3 { font-size: 12.5pt; font-weight: 700; margin: 5mm 0 1.5mm; break-after: avoid; page-break-after: avoid; }
p { margin: 0 0 2.6mm; }
ul, ol { margin: 0 0 3mm; padding-left: 6mm; }
li { margin: 0 0 1.2mm; }
a { color: var(--pen); text-decoration: none; }
code { font-family: "Noto Sans Mono CJK KR", "Noto Sans Mono", monospace; font-size: 9.5pt; background: #F3EFE4; padding: 0 1.2mm; border-radius: 1mm; }
strong { font-weight: 700; }
blockquote { margin: 3mm 0 4mm; padding: 3mm 4mm; background: #F4F6FF; border-left: 3pt solid var(--pen); border-radius: 0 2mm 2mm 0; font-size: 10pt; break-inside: avoid; }
blockquote p { margin: 0; }
p.figure { margin: 3mm 0 1mm; text-align: center; break-inside: avoid; page-break-inside: avoid; break-after: avoid; page-break-after: avoid; }
p.figure img { max-width: 100%; max-height: 90mm; border: 0.6pt solid #D9D2C2; border-radius: 2mm; }
p.figure img.tall { max-height: 112mm; }
p.cap { font-size: 9pt; color: var(--sub); text-align: center; margin: 0 0 4mm; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 4mm; font-size: 9.3pt; line-height: 1.5; break-inside: avoid; page-break-inside: avoid; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th, td { border: 0.6pt solid var(--line); padding: 1.6mm 2.2mm; vertical-align: top; text-align: left; }
th { background: #F3EFE4; font-weight: 700; }
tbody tr:nth-child(even) td { background: #FFFCF5; }
nav.toc { margin: 8mm 0 0; padding: 5mm 6mm; border: 0.8pt solid var(--line); border-radius: 3mm; background: var(--paper); }
nav.toc p { margin: 0 0 2mm; font-weight: 800; font-size: 12pt; }
nav.toc ol { margin: 0; padding-left: 6mm; columns: 2; column-gap: 10mm; }
nav.toc li { margin: 0 0 1.5mm; }
.cover-band { height: 6mm; background: linear-gradient(90deg, var(--pen) 0 70%, var(--hl) 70% 100%); border-radius: 1.5mm; margin-top: 4mm; }
"""

md = open(SRC, encoding="utf-8").read()
body = subprocess.run(
    ["pandoc", "-f", "gfm", "-t", "html5", "--wrap=none"],
    input=md, capture_output=True, text=True, check=True,
).stdout

# 그림만 있는 문단 → figure, '▲' 문단 → 그림 설명
body = re.sub(r"<p>(<img [^>]+>)</p>", r'<p class="figure">\1</p>', body)
body = re.sub(r"<p>▲", '<p class="cap">▲', body)
# 세로로 긴 모바일 스크린샷은 높이 한도를 따로 준다
body = re.sub(r'(<img src="img/13-[^"]+")', r'\1 class="tall"', body)

# 목차: h2 제목과 id를 모아 <!-- toc --> 자리에 넣는다
heads = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body)
if len(heads) != 9:
    sys.exit(f"목차 항목이 9개가 아닙니다: {len(heads)}")
items = "".join(f'<li><a href="#{hid}">{re.sub(r"^[0-9]+[.] *", "", text)}</a></li>' for hid, text in heads)
toc = f'<nav class="toc" aria-label="목차"><p>목차</p><ol>{items}</ol></nav><div class="cover-band"></div>'
if "<!-- toc -->" not in body:
    sys.exit("<!-- toc --> 표시가 없습니다")
body = body.replace("<!-- toc -->", toc)

# 표지 쪽에 1장까지 싣고, 2장부터는 흐름대로(그림·표는 쪽 사이에서 잘리지 않게)
PAGE_BREAK_BEFORE = {"2", "3", "5"}
def mark(m: re.Match) -> str:
    num = re.match(r"([0-9]+)", m.group(2))
    cls = ' class="pb"' if num and num.group(1) in PAGE_BREAK_BEFORE else ""
    return f'<h2 id="{m.group(1)}"{cls}>{m.group(2)}</h2>'
body = re.sub(r'<h2 id="([^"]+)">(.*?)</h2>', mark, body)

doc = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>로키패스 사용설명서</title>
<style>{CSS}</style>
</head>
<body><main>
{body}
</main></body>
</html>
"""
open(OUT, "w", encoding="utf-8").write(doc)
print(f"{OUT}: 장 {len(heads)}개, 그림 {body.count('<img ')}장")
