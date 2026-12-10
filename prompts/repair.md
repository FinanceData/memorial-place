직전 응답이 아래 JSON 스키마를 통과하지 못했다.
실패 사유: {{error}}
받은 응답(앞부분): {{raw}}

스키마:
{"chunks":[{"order":number,"stationId":string,"answer":string,"keywords":string[],"hint":string,"scene":string,"link":string,"examPoint":string,"needsUnderstanding":boolean}]}

수정 규칙:
- 누락 필드는 원문 응답에서 추론해 채운다. 추론할 수 없으면 빈 문자열/빈 배열.
- chunks 배열 외의 텍스트는 모두 제거한다. 코드블록·설명·사과문 금지.
- 원문 응답의 장면 문장은 최대한 보존한다(새로 쓰지 않는다).
