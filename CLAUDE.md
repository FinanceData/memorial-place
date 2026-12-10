# CLAUDE.md — 로키패스 저장소 작업 규칙

이 저장소는 「2026 일상의 편리를 위한 AI서비스개발 공모전」 출품작 **로키패스(LociPass)** 하나만 담는다.
정본은 공모전 개발 명세(노션 페이지)이며, 판단이 서지 않으면 그 문장을 그대로 따른다. 사람이 읽는 안내는 `README.md`.

## 금지·원칙

- 앱에 로그인·결제·광고·외부 분석 스크립트(GA 등)를 넣지 않는다.
- 심사위원에게 유료 API를 요구하지 않는다. 데모 3종이 키 없이 모든 기능을 보여 줘야 한다(데모가 본선).
- AI 키는 사용자가 설정 화면에서 넣고 localStorage에만 둔다. 키를 로그·화면·URL·전송 데이터에 남기지 않고, 에러 메시지 속 키는 가린다(`src/ai/errors.ts`).
- 실제 키·개인정보·로컬 경로를 커밋하지 않는다. `.env.example`은 자리표시만. 커밋 전 `git grep -nE "sk-|AIza"` — 설명 문구·정규식·자리표시·테스트용 가짜 키만 허용.
- 이 제출물은 단독으로 완결한다. 다른 공모전 제출물과 코드·데모 데이터·문서를 공유하지 않고, 이 앱을 다른 공모전 산출물로 재사용하지 않는다.
- 다른 사람의 앱 화면·문구를 복제하지 않는다. 영상·스크린샷에 타인 개인정보나 키 입력값이 보이지 않게 한다.
- 데이터 스키마(`src/types.ts`)의 이름·필드명을 바꾸지 않는다.
- 신청서는 사용자가 직접 제출한다. 개인정보·동의·시상식 참석은 사용자가 결정한다. 발표자료·문서에 사용자의 이름·연락처를 넣지 않는다.

## 순서와 확인

- 시간이 모자라면 URL → 사용설명서 → 영상 → 발표자료 순서로 지킨다.
- 코드를 바꾼 뒤: `npm run typecheck && npm test && npm run e2e && npm run e2e:artifact`, 그다음 `npm run package:offline && npm run e2e:offline`(파일 제출용 판을 같은 코드로 맞춘다)
- 배포한 뒤: `npm run verify:deploy -- <주소>` 결과와 시각을 `docs/deploy.md`에 남긴다. 배포 주소는 `scripts/site.json` 한 곳에서 바꾼다.
- 단계를 마칠 때마다 `docs/run-log.md`에 시각 / 한 일 / 근거 명령 / 결과 / 남은 문제를 5줄 이내로 쓴다.
- 산출물 재생성 순서: `npm run build` → `npm run shots` → `npm run manual:pdf` → `npm run video:record && npm run video:render` → `npm run deck` → `npm run package:offline`.
- Claude 사이트(아티팩트) 판은 `npm run build:artifact`. 이 판에는 PPTX와 자막 파일(.vtt)을 올리지 않는다(PPTX는 발표자료 PDF로 대신, 자막은 영상에 구워져 있음).
