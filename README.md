# 로키패스(LociPass) — 기억의 궁전 자격증 암기 트레이너

**서비스 주소: https://claude.ai/artifact/G7DZ6j3E3eTmGt1jWtL6nW**
사용설명서(영상·PDF 내려받기 포함): https://claude.ai/artifact/G7DZ6j3E3eTmGt1jWtL6nW#manual

> 자격증 목록을 기억의 궁전으로 바꿔 10분 만에 외우고, 시험일까지 잊지 않게.

요약을 붙여넣으면 10~20개의 암기 청크로 나누고, 익숙한 공간(우리 집·출근길·사무실)의 지점마다 과장된 장면을 붙여
머릿속으로 걷기 · 콕 집어 퀴즈 · 오답방으로 꺼내는 연습을 시키고, 시험일에 맞춘 복습 일정을 캘린더 파일(.ics)로 내보내는 정적 웹앱입니다.
로그인·서버·API 키 없이 브라우저에서 바로 동작하고, 첫 화면의 데모 3종 중 하나를 누르면 모든 기능을 체험할 수 있습니다.

2026 일상의 편리를 위한 AI서비스개발 공모전 출품작입니다.

## 제출물 4종

| 제출물 | 어디에 | 다시 만드는 명령 |
| --- | --- | --- |
| 서비스 URL | 위 주소 · 배포 기록 [docs/deploy.md](docs/deploy.md) | `npm run build:artifact` |
| 사용설명서 | 앱의 '사용설명서' 화면 · `public/manual/manual.pdf`(A4 12쪽) · 원본 `docs/manual.md` | `npm run manual:pdf` |
| 시연 영상 | `public/manual/demo.mp4`(2분 40초, 1080p, 자막 포함) · 대본 `docs/demo-script.md` | `npm run video:record && npm run video:render` |
| 발표자료 | `public/manual/deck.pptx`(10장, 발표 노트 포함) · `deck.pdf`(10쪽) · 문안 `docs/deck.md` | `npm run deck` |

제출 전 확인: [docs/submission-checklist.md](docs/submission-checklist.md) · 작업 기록: [docs/run-log.md](docs/run-log.md)

## 5분 안에 실행하기

1. Node.js 18 이상을 준비합니다(22 권장, `.nvmrc`).
2. `npm install`
3. `npm run dev` → 브라우저에서 http://localhost:5173
4. 첫 화면의 데모 카드(정보처리기사 OSI 7계층 · 금융·투자 법규 핵심 10선 · 한국사 근현대 10사건)를 누르면 키 없이 바로 체험됩니다.

## 빌드와 배포

| 명령 | 결과 | 쓰는 곳 |
| --- | --- | --- |
| `npm run build` | `dist/` — 일반 정적 사이트(주소 경로 방식) | Vercel(`vercel.json`), Netlify·Cloudflare Pages(`public/_redirects`) |
| `npm run build:pages` | `dist/` + `404.html`, 기준 경로 `/memorial-place/`(`VITE_BASE`로 변경) | GitHub Pages |
| `npm run build:file` | `dist-file/index.html` 한 파일(해시 주소 방식) | 파일을 더블클릭해 열기 |
| `npm run package:offline` | `release/locipass.zip`(한 폴더 + 실행 방법 README) · `release/locipass.html`(HTML 한 파일, 사용설명서 그림 포함) | 공개 주소를 쓸 수 없을 때 파일 제출(신청서 11-C) |
| `npm run build:artifact` | `dist-artifact/index.html` 한 파일(해시 주소 방식, 주소는 `scripts/site.json`) | Claude 사이트(현재 배포처) |

`SITE_URL`을 주면 링크 미리보기(`og:url`·`og:image`)가 그 주소로 들어갑니다. 미리보기 그림은 `public/og.png`(발표자료 1장에서 생성)입니다.

배포 후 검사: `npm run verify:deploy -- <주소>` — 주소를 빼면 `scripts/site.json`의 주소, `--local`이면 `dist/`를 내장 서버로 띄워 같은 검사를 합니다.
명세의 '배포 후 필수 검증' 5종과 `/manual` 직접 접근, 내려받기 파일을 확인하고 스크린샷 3장을 `docs/deploy/`에 남깁니다.

## 테스트

- `npm test` — 단위 테스트 28개(Vitest: 청크 분해 · 키워드 채점 · 복습 일정 · .ics 생성 · 장면 생성기)
- `npm run e2e` — 브라우저 테스트 12개(Playwright: 데모 · 걷기 · 퀴즈 · 오답방 · 일정과 .ics · 설정 · 모바일 · /manual · 내 자료로 만들기)
- `npm run e2e:artifact` — Claude 사이트 판을 배포본과 같은 배치로 띄워 같은 테스트 + Claude 내려받기 기능 대역 검사 5개
- `npm run e2e:offline` — `release/`의 오프라인 판(ZIP을 풀어 파일로 연 판)으로 같은 테스트 + 오프라인 전용 3개(HTML 한 파일 판 · ZIP 안에서 바로 연 경우 포함)
- `npm run typecheck` — TypeScript 검사

## 산출물 다시 만들기

필요한 도구: Chrome 또는 Chromium, ffmpeg(libass 포함), Python 3와 `python-pptx`·`Pillow`·`qrcode`·`pypdf`, LibreOffice, Noto Sans CJK KR 글꼴, poppler-utils, (선택) zbar-tools(QR 판독 검사).

1. `npm run build`
2. `npm run shots` — 스크린샷 17장 → `docs/img/`(01~13 사용설명서, 14~17 발표자료)
3. `npm run manual:pdf` — `docs/manual.md` → `public/manual/manual.pdf` + 웹용 그림
4. `npm run video:record && npm run video:render` — `public/manual/demo.mp4`
5. `npm run deck` — `public/manual/deck.pptx`·`deck.pdf`·`public/og.png`(넘침 검사·QR 판독 포함)
6. `npm run package:offline` — 파일 제출용 `release/locipass.zip`·`locipass.html`(위 산출물을 담는다)

배포 주소가 바뀌면 `scripts/site.json`을 고친 뒤 4·5번(영상 마지막 컷과 발표자료 10장의 QR)을 다시 만듭니다.

## AI 키(선택)

키가 없어도 규칙 기반 생성기로 모든 기능이 동작합니다. AI로 장면을 쓰려면 앱의 설정 화면에서 OpenAI · Google Gemini · OpenAI 호환(Ollama·LM Studio 등) 중 하나의 키를 넣습니다.
키는 그 브라우저의 localStorage에만 저장되고, 호출하는 AI 제공자 외에는 어디로도 전송되지 않으며, 화면·에러 메시지에는 가려서 표시됩니다.
저장소에는 키를 넣지 않습니다(`.env.example`은 자리표시만). Claude 사이트에서 열면 키 없이 Claude가 장면을 쓰는 선택지가 하나 더 보입니다.

## 폴더 구조

```
src/        routes(화면 11개) · components · store(Zustand·IndexedDB) · ai(제공자·규칙 기반 생성기) · lib(청크·채점·일정·.ics) · data(데모 3종)
tests/      unit(Vitest) · e2e(Playwright)
docs/       manual.md · deck.md · demo-script.md · deploy.md · run-log.md · submission-checklist.md · img/ · deploy/
prompts/    AI 프롬프트 원본
public/     favicon.svg · og.png · manual/(사용설명서 PDF · 발표자료 · 영상)
release/    파일 제출용 오프라인 판(locipass.zip · locipass.html)
scripts/    shots · manual-pdf · record-demo · render-video · build-deck · verify-deploy · package-offline
video/      녹화 무대(stage) · 자막(demo.srt)
```
