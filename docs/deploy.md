# 배포 기록

| 항목 | 값 |
| --- | --- |
| 서비스 URL | **https://claude.ai/artifact/G7DZ6j3E3eTmGt1jWtL6nW** |
| 사용설명서 링크 | https://claude.ai/artifact/G7DZ6j3E3eTmGt1jWtL6nW#manual |
| 배포처 | Claude 사이트(Claude 아티팩트) — 신청서 11-A가 허용하는 배포처('Claude 사이트') |
| 최초 배포 | 2026-12-10 13:40 KST (앱 단일 HTML) |
| 최종 배포 | 2026-12-10 15:35 KST — 버전 `1796884512-1e48`, 파일 19개 |
| 빌드 명령 | `npm run build:artifact` → `dist-artifact/index.html` (주소는 `scripts/site.json`에서 읽음) |
| 공개 범위 | **아직 소유자만 열람** — 제출 전에 소유자가 공개로 바꿔야 함(아래 '사용자가 할 일') |

## 배포처를 고른 과정 (명세의 순서대로)

| 순위 | 배포처 | 결과 |
| --- | --- | --- |
| 1 | Vercel | 작업 환경에 Vercel 토큰·로그인이 없어 건너뜀 |
| 2 | GitHub Pages | 저장소가 비공개이고, 작업 환경의 GitHub 접근에서 Pages API 경로가 막혀(HTTP 403) 건너뜀 |
| 3 | Cloudflare Pages | Cloudflare 토큰이 없어 건너뜀 |
| → | Claude 사이트 | 앱을 단일 HTML로 빌드해 배포하고, 사용설명서·영상·발표자료 PDF를 같은 아티팩트의 파일로 함께 올림 |

## 배포된 파일 (19개)

| 경로 | 크기 | 내용 |
| --- | --- | --- |
| `index.html` | 409 KB | 앱 전체(해시 주소 방식, 스크립트·스타일 포함 단일 HTML) |
| `favicon.svg` | 0.2 KB | 아이콘 |
| `manual/manual.pdf` | 4.7 MB | 사용설명서 A4 12쪽 |
| `manual/deck.pdf` | 1.4 MB | 발표자료 10쪽 |
| `manual/demo.mp4` | 9.1 MB | 시연 영상 2분 40초, 1920×1080, 자막 포함 |
| `manual/poster.jpg` | 95 KB | 영상 표지 |
| `manual/img/01~13.png` | 3.3 MB | 사용설명서 화면의 그림 13장 |

올린 19개 파일의 sha256이 저장소에서 빌드한 파일과 모두 같음을 배포 직후 확인했다(15:35 KST 재배포 뒤 재확인).

### 일반 배포판과 다른 점 (Claude 사이트 판)

- **PPTX는 싣지 않았다.** 사용설명서 화면의 내려받기 버튼은 3개: 사용설명서 PDF · 발표자료 PDF · 시연 영상 MP4. PPTX는 저장소의 `public/manual/deck.pptx`(일반 배포판에서는 버튼 4개).
- **자막 파일(`demo.vtt`)은 뺐다.** Claude 사이트가 이 형식을 내보내지 않아(415) 콘솔 에러가 났다. 자막은 영상 화면에 이미 구워져 있다.
- **내려받기**는 Claude 사이트의 내려받기 기능을 거친다(일반 브라우저의 `<a download>`는 Claude 사이트에서 막힘). 보는 사람이 저장 확인 창에서 이름·크기를 보고 허락해야 저장된다. 이 기능을 쓸 수 없는 화면이면 내려받기 버튼을 감추고 "영상과 본문은 여기서 그대로 볼 수 있다"는 안내를 보인다. 저장 확인 창이 이미 떠 있으면 "잠시 뒤 다시", 파일을 저장할 수 없는 앱이면 "브라우저나 컴퓨터에서 열기"를 안내한다.
- **짧은 주소**: `…#manual`(사용설명서), `#osi` · `#finance` · `#history`(데모), `#osi-walk` 같은 '데모-화면' 조합, `#prefs`(설정), `#new`(내 자료로 만들기).
- **링크 미리보기**(`og:*`)는 claude.ai가 만든다(현재 `og:title` = "Claude Artifact"). 앱의 `og.png`는 일반 배포판에서만 쓰인다.

## 배포 후 검증

검사 스크립트: `scripts/verify-deploy.mjs`(`npm run verify:deploy -- <주소>`). 명세의 '배포 후 필수 검증' 5종 + `/manual` 직접 접근 + 내려받기 파일.

### 1) 같은 코드의 일반 배포판 — 2026-12-10 15:35 KST, `npm run verify:deploy -- --local`

| 검사 | 결과 | 내용 |
| --- | --- | --- |
| 1. HTTP 응답 200 · text/html | ✅ | 200 text/html; charset=utf-8 |
| 2-1. 첫 화면 데모 카드 3개(쿠키 없는 새 컨텍스트) | ✅ | 3개, 0.1초 |
| 2-2. OSI 데모 1클릭 진입 | ✅ | 장면 카드 7장 |
| 2-3. 콘솔 에러 0건 | ✅ | 0건 |
| 3. 모바일 390×844 걷기 완주 | ✅ | 7지점 → 완료 화면 |
| 4. og:title·og:image 응답 | ✅ | og:title="로키패스 — 시험 전날, 목록이 사라지지 않게", og:image=/og.png (200 image/png) |
| 5. 시크릿 창(새 컨텍스트) 재확인 | ✅ | 데모 카드 3개 |
| 6. /manual 직접 접근 | ✅ | 200, 본문·목차 표시 |
| 6-1. 내려받기 버튼·영상 | ✅ | 버튼 4개, 영상 1개 |
| 6-2. 콘솔 에러 0건(/manual 포함) | ✅ | 0건 |
| 7. 내려받기 파일 200 | ✅ | manual.pdf · deck.pdf · deck.pptx · demo.mp4 · og.png |

스크린샷(이 검사에서 촬영): `docs/deploy/desktop.png`(1280×800 첫 화면) · `docs/deploy/mobile.png`(390×844 첫 화면) · `docs/deploy/walk.png`(390×844 걷기 완주)

### 2) Claude 사이트 판 — 2026-12-10 15:36 KST

- 배포한 19개 파일 그대로를 Claude 아티팩트 화면에 띄워 확인: 첫 화면 데모 3카드, 사용설명서 화면(영상·본문), OSI 데모 진입 모두 정상, **콘솔 에러 0건**(자막 파일을 뺀 뒤). 15:35 재배포(영상을 열지 못하면 깨진 재생기 대신 안내를 보이게 함) 뒤 사용설명서 화면을 다시 띄워 영상(2:40)·본문 정상, 콘솔 에러 0건.
- `npm run e2e:artifact` — 배포본과 같은 배치(PPTX·자막 파일 제외)를 띄우고 해시 주소로 브라우저 테스트: **16개 통과, 4개 건너뜀**(일반 브라우저 다운로드로 .ics를 받는 7번은 Claude 사이트 판에서 아래 B가 대신 검사, 나머지 3개는 오프라인 판 전용).
  Claude의 내려받기 기능 자리에 같은 모양의 대역을 두고 확인한 것(`tests/e2e/artifact.spec.ts`):
  - A. `…#manual` 짧은 주소로 사용설명서가 열리고, PPTX 버튼 없이 사용설명서 PDF(4,686,997바이트) · 발표자료 PDF(1,407,009바이트) · 영상 MP4(9,112,383바이트)를 **원본과 같은 크기 그대로** 넘김, 콘솔 에러 0
  - B. 일정 화면의 .ics를 넘김(`locipass-demo-history10-YYYYMMDD.ics`, VEVENT 5개 이상, 알림 포함)
  - C. 내려받기를 못 쓰는 화면: 버튼을 감추고 안내, 영상은 그대로 재생, 콘솔 에러 0
  - D. 저장 실패 코드(`rate_limited`, `host_unavailable`)마다 맞는 안내 문구
- PDF·MP4·ICS는 모두 Claude 내려받기 기능의 허용 형식이고, 일반 저장에는 크기 제한이 없다(기능 문서 기준). 실제 저장 확인 창은 Claude 사이트가 띄우므로 공개 후 한 번 눌러 본다(아래 2번).

### 3) 실제 주소 — 2026-12-10 15:07 KST, `npm run verify:deploy`(15:21·15:35 재배포 뒤에도 주소 같음)

- `curl -sI` → **200 text/html** ✅
- 브라우저 검사는 하지 못했다: 이 작업 환경의 네트워크 정책이 claude.ai의 화면 자원 호스트를 막아 앱이 뜨지 않았고, 아티팩트가 아직 소유자 전용이다. 공개 후 사용자가 직접 확인한다.

## 사용자가 할 일 (제출 전, 5분)

1. claude.ai에서 서비스 URL을 열고 오른쪽 위 **Share(공유)** 에서 링크가 있는 누구나 볼 수 있게 **공개**로 바꾼다. (신청서 12-A의 '링크가 있는 모든 사용자 – 뷰어' 조건)
2. **시크릿 창**에서 확인한다.
   - 서비스 URL → 데모 카드 3개가 보이고, 첫 카드를 누르면 장면 카드 7장
   - `…#manual` → 영상이 재생되고, '사용설명서 PDF' 버튼으로 내려받아짐
   - 로그인 화면이 나오면 1번 공개 설정이 안 된 것이다.
3. (선택) 자기 PC에서 `npm install && npm run verify:deploy` — 모두 ✅이면 `docs/deploy/*.png`가 실제 주소 화면으로 바뀐다.
4. 마감 후에도 아티팩트를 **삭제하거나 공유를 끄지 않는다.** 공개한 뒤 다시 배포했다면 공유 메뉴에서 공유 버전을 최신으로 올린다(공유된 버전은 자동으로 바뀌지 않는다).

## 공개 주소를 쓸 수 없을 때: 파일 제출용 오프라인 판

명세 Phase 3 '막혔을 때'의 대비책이다. 조직 설정 등으로 아티팩트를 공개할 수 없으면 신청서 11번을 '② 파일로 낼게요'로 바꾸고 아래 파일을 올린다(11-C 조건: HTML 1개 또는 ZIP 1개, 여러 파일은 한 폴더 ZIP + 실행 방법 README). 바꿀 신청서 값은 `docs/submission-checklist.md` '대비책'.

| 파일 | 크기 | 내용 | 쓰는 때 |
| --- | --- | --- | --- |
| `release/locipass.zip` | 20.6 MB | 한 폴더(`locipass/`): `index.html` · `README.txt`(실행 방법) · `manual/`(사용설명서 PDF · 영상 MP4 · 발표자료 PDF·PPTX · 그림 13장) | 기본. 압축을 풀고 `index.html`을 더블클릭하면 인터넷 없이 동작 |
| `release/locipass.html` | 1.45 MB | HTML 한 파일: 앱 전체 + 사용설명서 본문과 그림(WebP로 줄여 파일 안에 넣음). 영상·PDF는 없음 | 업로드 크기 제한에 ZIP이 걸릴 때 |

- 만드는 명령: `npm run package:offline` (= `npm run build:file` → `scripts/package-offline.py`). 웹 배포용 `og.png`·`_redirects`는 넣지 않는다.
- 검사: `npm run e2e:offline` — ZIP을 표준 구현(파이썬 zipfile)으로 풀어 `file://`로 열고 브라우저 테스트 전체와 오프라인 전용 3개를 돌린다. 2026-12-10 15:33 KST **15개 통과**, 5개 건너뜀(Claude 사이트 판 전용).
  - ZIP 판: 데모 · 걷기 · 퀴즈 · 오답방 · 일정과 .ics · 설정 · 모바일 · 사용설명서 모두 통과. 사용설명서 화면의 영상(160초) 재생 준비, 그림 13장, 내려받기 4개(받은 PDF 크기가 원본과 같음), 콘솔 에러 0
  - HTML 한 파일 판: 데모 3카드 → OSI 장면 카드 7장, 사용설명서 그림 13장이 파일 안에서 열림, 영상 자리는 '함께 제출한 자료' 안내, .ics 내려받기, 콘솔 에러 0
  - ZIP 안에서 바로 연 경우(영상 파일 없음): 깨진 재생기 대신 '압축을 모두 푼 뒤 다시 열라'는 안내
- 개인정보·키·로컬 경로 검사: 두 파일과 ZIP 안 `README.txt` 모두 0건

## 다른 곳에 직접 배포하려면

- Vercel: `npx vercel --prod` (SPA 경로 처리는 `vercel.json`에 있음)
- Netlify·Cloudflare Pages: `npm run build` 후 `dist/`를 올림(`_redirects` 포함). Cloudflare: `npx wrangler pages deploy dist --project-name locipass`
- GitHub Pages(공개 저장소): `VITE_BASE=/<저장소이름>/ npm run build:pages` → `dist/`를 Pages로 게시
- 파일 제출(ZIP·HTML): `npm run package:offline` → `release/` (위 '공개 주소를 쓸 수 없을 때')

배포 주소가 바뀌면 `scripts/site.json`을 고치고 `SITE_URL=<주소> npm run build`, 그다음 영상·발표자료의 QR을 다시 만든다(`npm run video:record && npm run video:render`, `npm run deck`).
