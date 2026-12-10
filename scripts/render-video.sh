#!/usr/bin/env bash
# 시연 영상 렌더: video/raw/frames.ffconcat(record-demo.mjs 결과) + video/demo.srt
#   → public/manual/demo.mp4 (1920×1080, H.264, 자막 굽기) + demo.vtt + poster.jpg
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f video/raw/frames.ffconcat ] || { echo "먼저 npm run video:record 를 실행하세요" >&2; exit 1; }
mkdir -p public/manual video/tmp
TOTAL=$(python3 -c "import json;print(json.load(open('video/raw/timeline.json'))['total'])")

# 자막: 아래 띠(1080 중 마지막 180px) 안에 들어가게 아래 여백을 둔다. 글꼴은 fontconfig의 Noto Sans KR(→ Noto Sans CJK KR)
STYLE="FontName=Noto Sans KR,FontSize=18,Bold=1,Outline=1,Shadow=0,MarginV=9"
ffmpeg -v error -y \
  -f concat -safe 0 -i video/raw/frames.ffconcat \
  -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=48000 \
  -vf "fps=30,scale=1920:1080:flags=lanczos,subtitles=video/demo.srt:force_style='${STYLE}'" \
  -c:v libx264 -preset medium -crf 21 -pix_fmt yuv420p -movflags +faststart \
  -c:a aac -b:a 128k -t "$TOTAL" \
  public/manual/demo.mp4

# 웹 재생기용 자막 트랙(자막은 영상에 이미 구워져 있으므로 기본값으로 켜지 않는다)
python3 - <<'PY'
import re
srt = open('video/demo.srt', encoding='utf-8').read().strip()
vtt = 'WEBVTT\n\n' + re.sub(r'(\d\d:\d\d:\d\d),(\d\d\d)', r'\1.\2', srt) + '\n'
open('public/manual/demo.vtt', 'w', encoding='utf-8').write(vtt)
PY
# 포스터: 제목 장면이 다 그려진 9초 지점
ffmpeg -v error -y -ss 9 -i public/manual/demo.mp4 -frames:v 1 -q:v 3 public/manual/poster.jpg

# 검사: 길이 2:20~2:50, 1280×720 이상, 50MB 이하 + 첫 3초·마지막 3초 프레임
read -r W H D <<<"$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height:format=duration -of default=nw=1:nk=1 public/manual/demo.mp4 | tr '\n' ' ')"
SIZE=$(stat -c %s public/manual/demo.mp4)
printf 'demo.mp4: %sx%s, %.1f초, %.1fMB\n' "$W" "$H" "$D" "$(echo "$SIZE/1048576" | bc -l)"
python3 - "$W" "$H" "$D" "$SIZE" <<'PY'
import sys
w, h, d, size = int(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4])
bad = []
if not 140 <= d <= 170: bad.append(f'길이 {d:.1f}초(2:20~2:50 밖)')
if w < 1280 or h < 720: bad.append(f'해상도 {w}x{h}')
if size > 50 * 1024 * 1024: bad.append(f'용량 {size/1048576:.1f}MB')
if bad: sys.exit('통과 기준 미달: ' + ', '.join(bad))
print('통과 기준: 길이·해상도·용량 OK')
PY
for t in 0.5 1.5 2.5; do ffmpeg -v error -y -ss "$t" -i public/manual/demo.mp4 -frames:v 1 "video/tmp/first-${t}.jpg"; done
for t in 157.5 158.5 159.5; do ffmpeg -v error -y -ss "$t" -i public/manual/demo.mp4 -frames:v 1 "video/tmp/last-${t}.jpg"; done
echo "확인용 프레임: video/tmp/first-*.jpg, video/tmp/last-*.jpg"
