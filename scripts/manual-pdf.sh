#!/usr/bin/env bash
# 사용설명서: docs/manual.md → docs/manual.html → public/manual/manual.pdf
# 그리고 /manual 페이지가 쓰는 웹용 이미지(public/manual/img, 가로 1440px)를 만든다.
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p public/manual
python3 scripts/lib/manual_html.py docs/manual.md docs/manual.html

CHROME="$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)"
[ -n "$CHROME" ] || { echo "Chrome이 없습니다. docs/manual.html을 브라우저에서 열어 PDF로 인쇄하세요." >&2; exit 1; }
SANDBOX=()
[ "$(id -u)" = "0" ] && SANDBOX=(--no-sandbox)   # 컨테이너(root)에서만 필요

"$CHROME" --headless=new "${SANDBOX[@]}" --disable-gpu --no-pdf-header-footer \
  --print-to-pdf=public/manual/manual.pdf "file://$PWD/docs/manual.html" 2>/dev/null

if command -v pdfinfo >/dev/null; then
  PAGES=$(pdfinfo public/manual/manual.pdf | awk '/^Pages:/{print $2}')
  echo "manual.pdf: ${PAGES}쪽, $(du -h public/manual/manual.pdf | cut -f1)"
  [ "$PAGES" -ge 8 ] || { echo "통과 기준 미달: 8쪽 이상이어야 합니다" >&2; exit 1; }
fi
if command -v pdffonts >/dev/null; then
  pdffonts public/manual/manual.pdf | awk 'NR>2 && $0 !~ / yes +yes /{bad=1} END{exit bad}' \
    || echo "경고: 임베드되지 않은 글꼴이 있습니다(pdffonts 확인)" >&2
fi

# 웹용 이미지: manual.md가 쓰는 원본(2배율)만 가로 1440px로 줄여 /manual 페이지 로딩을 가볍게
# (docs/img의 14~17번은 발표자료·영상용이라 배포본에 넣지 않는다)
python3 - <<'PY'
import pathlib, re
from PIL import Image
src, dst = pathlib.Path('docs/img'), pathlib.Path('public/manual/img')
used = sorted(set(re.findall(r'\]\(img/([\w.-]+\.png)\)', pathlib.Path('docs/manual.md').read_text(encoding='utf-8'))))
dst.mkdir(parents=True, exist_ok=True)
for old in dst.glob('*.png'):
    if old.name not in used:
        old.unlink()
for name in used:
    im = Image.open(src / name)
    if im.width > 1440:
        im = im.resize((1440, round(im.height * 1440 / im.width)), Image.LANCZOS)
    im.save(dst / name, optimize=True)
print(f"public/manual/img: {len(used)}장(manual.md가 쓰는 것만)")
PY
