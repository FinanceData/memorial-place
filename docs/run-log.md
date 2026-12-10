# 작업 기록 (run-log)

Phase마다 5줄: 시각 / 한 일 / 근거 명령 / 결과 / 남은 문제. 시각은 한국 표준시(KST), 날짜는 모두 2026-12-10.

## Phase 1 — 프로젝트 뼈대
- **시각**: 12:59–13:37
- **한 일**: Vite 6 · React 18 · TypeScript · Tailwind 3 뼈대, 데이터 스키마(`src/types.ts`), 데모 3종 27청크(`src/data/`), 프롬프트 원본(`prompts/`), `index.html` 메타·로딩 화면, `vercel.json`
- **근거 명령**: `npm install` · `npm run typecheck` · `npm run build`
- **결과**: 빌드 성공, 타입 오류 0
- **남은 문제**: 명세에 첨부된 스타터 ZIP 내려받기가 4번 실패(service_unavailable) → 명세 본문에서 파일을 다시 만듦. ZIP에만 있던 `docs/contract.md`·`package-info.json`은 없음(정본은 명세 페이지)

## Phase 2 — 5대 기능과 테스트
- **시각**: 13:00–13:54 (커밋 `e81a7e1` 13:37, `adc35ef` 13:54)
- **한 일**: 장소 경로 빌더, 자료→청크→장면(OpenAI·Gemini·호환 + 규칙 기반 생성기 + Claude 내장), 걷기·콕 집어 퀴즈·오답방, D-day 역산 복습·.ics·알림, 데모 모드, 설정(키 마스킹)
- **근거 명령**: `npm test` · `npm run e2e`
- **결과**: 단위 28/28, 브라우저 12/12 통과(명세 기준 10/10 이상)
- **남은 문제**: Lighthouse 점수(선택 항목)는 재지 않음

## Phase 3 — 퍼블릭 URL 배포
- **시각**: 13:40 최초 배포 → 15:21 최종 배포(파일 19개)
- **한 일**: Vercel(토큰 없음) → GitHub Pages(비공개 저장소, Pages API 403) → Cloudflare(토큰 없음)가 막혀 Claude 사이트로 배포. 사용설명서·영상·발표자료 PDF를 같은 주소에 재배포, 검사 스크립트 작성
- **근거 명령**: `npm run build:artifact` · `npm run e2e:artifact` · `npm run verify:deploy -- --local` · `npm run verify:deploy`
- **결과**: 일반 배포판 11/11 ✅, Claude 사이트 판 16 통과·1 건너뜀(내려받기 대역 검사 포함), 화면 확인 콘솔 에러 0, 실주소 HTTP 200 → `docs/deploy.md`
- **남은 문제**: 공개 전환은 소유자만 가능 → 사용자가 공개 후 시크릿 창 확인(실주소 브라우저 검사는 작업 환경 네트워크 정책으로 못 함)

## Phase 4 — 사용설명서
- **시각**: 13:54–14:03 (15:00 그림 갱신 후 다시 생성)
- **한 일**: 스크린샷 13장(`scripts/shots.mjs`), `docs/manual.md`(목차 9장) → A4 PDF, 앱의 `/manual` 화면(영상 · 내려받기 · 본문)
- **근거 명령**: `npm run shots` · `npm run manual:pdf` · `pdfinfo` · `pdffonts`
- **결과**: 12쪽, 그림 13장, Noto Sans CJK KR 임베드(한글 깨짐 없음)
- **남은 문제**: 없음

## Phase 5 — 시연 영상
- **시각**: 14:03–14:22
- **한 일**: 9컷 대본(`docs/demo-script.md`), 1280×720 녹화 무대(`video/stage`)를 1.5배로 녹화, ffmpeg로 자막을 구워 인코딩
- **근거 명령**: `npm run video:record` · `npm run video:render` · `ffprobe`
- **결과**: 2분 40초(160.0초, 기준 2:30±10초 안), 1920×1080 H.264, 9.1MB, 자막 9개, 마지막 컷에 URL·QR
- **남은 문제**: 캘린더 컷의 일정 칸 글자 잘림 → 오답 복습을 하루 단위로 묶어 해결. 주소가 바뀌면 다시 녹화

## Phase 6 — 발표자료와 최종 검수
- **시각**: 14:22–14:49 발표자료, 15:00–15:15 재배포·검수
- **한 일**: `docs/deck.md` 10장 문안 → `scripts/build-deck.py`(python-pptx) → PPTX → LibreOffice PDF(한·영 사이 자동 띄어쓰기를 끄고 변환), 10장 QR, `public/og.png`, `docs/submission-checklist.md`
- **근거 명령**: `npm run deck`(넘침 검사·QR 판독 포함) · `git grep -nE "sk-|AIza"`
- **결과**: PPTX 10장·발표 노트 10개, PDF 10쪽, 글상자·표 칸 218개 넘침 0, QR 판독 = 배포 URL, 키·개인정보 0건
- **남은 문제**: 발표자료는 이름 없이 '개인 출품'으로 표기(원하면 1장에 이름 추가). 신청서 제출·동의·시상식은 사용자 몫

## 대비책 — 파일 제출용 오프라인 판
- **시각**: 15:26–15:40
- **한 일**: 공개 공유가 막힐 때를 대비해 `release/locipass.zip`(한 폴더 + README)과 `release/locipass.html`(그림을 넣은 한 파일)을 만들고, 사용설명서 화면이 file://에서 콘솔 에러 없이 동작하게 고친 뒤 Claude 사이트 재배포(15:35)
- **근거 명령**: `npm run package:offline` · `npm run e2e:offline` · `npm run e2e` · `npm run e2e:artifact` · `npm run verify:deploy -- --local`
- **결과**: 오프라인 판 15 통과, 웹 12 통과, Claude 사이트 판 16 통과, 단위 28 통과, 배포 검사 11/11, 개인정보·키·로컬 경로 0건
- **남은 문제**: 아티팩트 공개 전환·실주소 확인·신청서 제출은 사용자 몫
