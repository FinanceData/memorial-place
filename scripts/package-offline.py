#!/usr/bin/env python3
"""파일 제출용 오프라인 판을 만든다(신청서 11번 ② '파일로 낼게요'에 올릴 파일).

명세 Phase 3 '막혔을 때': 공개 주소로 낼 수 없으면 결과물 파일(ZIP)로 제출 방식을 바꿀 수 있게 준비한다.
신청서 11-C 조건: HTML 1개 또는 ZIP 1개, 여러 파일은 한 폴더 ZIP + 실행 방법 README, .exe 불가.

만드는 것 (release/)
  locipass.zip   한 폴더(locipass/) ZIP: index.html · favicon.svg · manual/(사용설명서 PDF·영상·발표자료·그림) · README.txt
  locipass.html  HTML 한 파일: 앱 전체 + 사용설명서 본문과 그림(WebP로 줄여 파일 안에 넣음). 영상·PDF는 들어 있지 않다.

사용: npm run package:offline   (npm run build:file 을 먼저 돌린다)
"""
from __future__ import annotations

import base64
import hashlib
import io
import re
import sys
import zipfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist-file'
PUBLIC = ROOT / 'public'
OUT = ROOT / 'release'
FOLDER = 'locipass'
# ZIP 안 파일 시각을 고정해 같은 입력이면 같은 ZIP이 나오게 한다
STAMP = (2026, 12, 11, 0, 0, 0)
# 이미 압축된 형식은 다시 압축하지 않는다
STORED = {'.mp4', '.png', '.jpg', '.pptx', '.pdf'}

README = """로키패스(LociPass) - 기억의 궁전 자격증 암기 트레이너
오프라인 실행 판

[실행 방법]
1. 이 ZIP 파일의 압축을 모두 풉니다. (ZIP 안에서 바로 열면 영상과 그림이 보이지 않습니다.)
2. locipass 폴더의 index.html 을 더블클릭해 브라우저로 엽니다. Chrome 또는 Edge 최신판을 권장합니다.
3. 첫 화면의 데모 3종(정보처리기사 OSI 7계층 / 금융·투자 법규 핵심 10선 / 한국사 근현대 10사건) 중 하나를 누르면
   로그인과 API 키 없이 모든 기능을 체험할 수 있습니다.
   장면 카드 -> 걷기 -> 콕 집어 퀴즈 -> D-day 복습 계획 -> 캘린더(.ics) 내보내기

[함께 들어 있는 파일] manual 폴더
- manual.pdf  : 사용설명서 (A4 12쪽)
- demo.mp4    : 시연 영상 (2분 40초, 자막 포함)
- deck.pdf    : 발표자료 (10쪽)
- deck.pptx   : 발표자료 원본 (10장, 발표 노트 포함)
앱의 '사용설명서' 메뉴(컴퓨터는 왼쪽, 휴대폰은 위쪽)에서도 같은 영상을 보고 파일을 내려받을 수 있습니다.

[참고]
- 인터넷 연결 없이 동작합니다. 본인 자료로 새 세트를 만들 때만, 설정 화면에서 넣은 AI 키로
  해당 AI 제공자(OpenAI·Gemini·로컬 LLM)에 연결합니다.
- 키와 학습 기록은 이 브라우저에만 저장되고 어디로도 전송되지 않습니다(호출 대상 제공자 제외).
"""


def fail(msg: str) -> None:
    print(f'package-offline: {msg}', file=sys.stderr)
    sys.exit(1)


def webp_data_uri(png: Path) -> str:
    buf = io.BytesIO()
    Image.open(png).convert('RGB').save(buf, format='WEBP', quality=85, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')


def build_single(html: str) -> str:
    """HTML 한 파일 판: 표시(meta)를 넣고, 사용설명서 그림과 아이콘을 파일 안에 넣는다"""
    if '<meta name="locipass-bundle"' in html:
        fail('dist-file/index.html 에 이미 한 파일 판 표시가 있다')
    html = html.replace('<head>', '<head>\n    <meta name="locipass-bundle" content="single" />', 1)
    refs = sorted(set(re.findall(r'\]\(img/([\w.-]+\.png)\)', html)))
    if not refs:
        fail('앱 안의 사용설명서에서 그림 참조를 찾지 못했다')
    for name in refs:
        src = PUBLIC / 'manual' / 'img' / name
        if not src.is_file():
            fail(f'그림 파일이 없다: public/manual/img/{name}')
        html = html.replace(f'](img/{name})', f']({webp_data_uri(src)})')
    if '](img/' in html:
        fail('파일 안에 넣지 못한 그림 참조가 남았다')
    icon = (PUBLIC / 'favicon.svg').read_bytes()
    html = html.replace('href="./favicon.svg"', 'href="data:image/svg+xml;base64,' + base64.b64encode(icon).decode('ascii') + '"', 1)
    if './favicon.svg' in html or './manual/' in html.split('<script', 1)[0]:
        fail('한 파일 판에 바깥 파일 참조가 남았다')
    return html


def zip_entries() -> list[tuple[str, bytes]]:
    """ZIP에 넣을 (경로, 내용) 목록. og.png·_redirects 같은 웹 배포용 파일은 뺀다"""
    entries: list[tuple[str, bytes]] = [
        (f'{FOLDER}/README.txt', ('﻿' + README).replace('\n', '\r\n').encode('utf-8')),
        (f'{FOLDER}/index.html', (DIST / 'index.html').read_bytes()),
        (f'{FOLDER}/favicon.svg', (DIST / 'favicon.svg').read_bytes()),
    ]
    manual = DIST / 'manual'
    for p in sorted(manual.rglob('*')):
        if p.is_file() and not p.name.startswith('.'):
            entries.append((f'{FOLDER}/manual/{p.relative_to(manual).as_posix()}', p.read_bytes()))
    need = {'manual.pdf', 'deck.pdf', 'deck.pptx', 'demo.mp4', 'poster.jpg'}
    have = {Path(n).name for n, _ in entries}
    if need - have:
        fail(f'dist-file/manual 에 빠진 파일: {sorted(need - have)}')
    return entries


def write_zip(path: Path, entries: list[tuple[str, bytes]]) -> None:
    with zipfile.ZipFile(path, 'w') as z:
        for name, data in entries:
            info = zipfile.ZipInfo(name, date_time=STAMP)
            info.external_attr = 0o644 << 16
            info.create_system = 3
            info.compress_type = zipfile.ZIP_STORED if Path(name).suffix.lower() in STORED else zipfile.ZIP_DEFLATED
            z.writestr(info, data, compresslevel=9)
    with zipfile.ZipFile(path) as z:
        bad = z.testzip()
        if bad:
            fail(f'ZIP 검사 실패: {bad}')


def main() -> None:
    index = DIST / 'index.html'
    if not index.is_file():
        fail('dist-file/index.html 이 없다. npm run build:file 을 먼저 돌린다')
    html = index.read_text(encoding='utf-8')
    if '/home/' in html or '/tmp/' in html:
        fail('빌드 결과에 로컬 경로가 들어 있다')
    OUT.mkdir(exist_ok=True)

    single = OUT / 'locipass.html'
    single.write_text(build_single(html), encoding='utf-8')

    entries = zip_entries()
    archive = OUT / 'locipass.zip'
    write_zip(archive, entries)

    for p in (archive, single):
        digest = hashlib.sha256(p.read_bytes()).hexdigest()[:16]
        print(f'{p.relative_to(ROOT)}  {p.stat().st_size / 1e6:.2f} MB  sha256 {digest}…')
    print(f'ZIP 안 파일 {len(entries)}개 (한 폴더 {FOLDER}/)')


if __name__ == '__main__':
    main()
