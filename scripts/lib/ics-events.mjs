// 로키패스 .ics → 달력 그림용 일정 목록 (녹화 무대·발표자료 그림이 같이 쓴다)
const MAIN = ['①10분', '②1일', '③3일', '④7일', '⑤6주'];

/** @returns {{ start: string, kind: 'main'|'wrong', title: string }[]} start = KST 'YYYYMMDDTHHMMSS' */
export function icsEvents(text) {
  const ics = text.replace(/\r\n[ \t]/g, '');
  return [...ics.matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)].map((m) => {
    const start = /DTSTART[^:]*:(\d{8}T\d{6})/.exec(m[1])[1];
    const summary = /SUMMARY:(.*)/.exec(m[1])[1];
    const n = Number(/(\d+)회차/.exec(summary)?.[1] ?? 0);
    const wrong = summary.includes('오답');
    return { start, kind: wrong ? 'wrong' : 'main', title: wrong ? '오답 복습' : MAIN[n - 1] ?? `${n}회차` };
  });
}

/** 오늘(KST) 'YYYYMMDD' */
export const kstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10).replaceAll('-', '');
