// iCalendar(.ics) 생성 — 순수 함수. CRLF, 75옥텟 폴딩, UTF-8.
import type { Chunk, PlanSession } from '../types';
import { kstParts, MIN } from './time';
import { SESSION_MINUTES, sortPlan } from './schedule';

const p2 = (n: number) => String(n).padStart(2, '0');

/** KST 지역 시각 "YYYYMMDDTHHMMSS" */
export function kstStamp(d: Date): string {
  const p = kstParts(d);
  return `${p.y}${p2(p.m)}${p2(p.d)}T${p2(p.hh)}${p2(p.mm)}${p2(p.ss)}`;
}

/** UTC "YYYYMMDDTHHMMSSZ" */
export function utcStamp(d: Date): string {
  return `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`;
}

/** TEXT 값 이스케이프: \ ; , 줄바꿈 */
export function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

const enc = new TextEncoder();

/** 75옥텟마다 접는다(다음 줄은 공백 1칸으로 시작). 멀티바이트 문자는 쪼개지 않는다 */
export function foldLine(line: string): string {
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  let curBytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (curBytes + b > limit) {
      parts.push(cur);
      cur = '';
      curBytes = 0;
      limit = 74; // 앞의 공백 1옥텟
    }
    cur += ch;
    curBytes += b;
  }
  if (cur) parts.push(cur);
  return parts.join('\r\n ');
}

export interface IcsSetLike {
  id: string;
  title: string;
  chunks: Pick<Chunk, 'id' | 'order' | 'answer'>[];
}

export function buildIcs(set: IcsSetLike, plan: PlanSession[], now: Date = new Date()): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LociPass//PalaceCert//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(`로키패스 — ${set.title}`)}`,
    'X-WR-TIMEZONE:Asia/Seoul',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Seoul',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:KST',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];
  const byId = new Map(set.chunks.map((c) => [c.id, c]));
  for (const s of sortPlan(plan)) {
    const start = new Date(s.dueAt);
    const end = new Date(start.getTime() + SESSION_MINUTES * MIN);
    const rooms = s.chunkIds.map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => !!c);
    const answers = rooms.map((c) => escapeText(`${c.order}. ${c.answer}`)).join('\\n');
    const summary = s.index <= 5 ? `로키패스 ${s.index}회차 — ${set.title}` : `로키패스 ${s.index}회차(오답 복습) — ${set.title}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${set.id}-${s.index}@locipass`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART;TZID=Asia/Seoul:${kstStamp(start)}`,
      `DTEND;TZID=Asia/Seoul:${kstStamp(end)}`,
      `SUMMARY:${escapeText(summary)}`,
      `DESCRIPTION:${escapeText(`인출할 방 ${rooms.length}개`)}\\n${answers}`,
      'LOCATION:기억의 궁전',
      'BEGIN:VALARM',
      'TRIGGER:-PT10M',
      'ACTION:DISPLAY',
      'DESCRIPTION:로키패스 복습 10분 전',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function icsFileName(setId: string, now: Date = new Date()): string {
  return `locipass-${setId}-${kstStamp(now).slice(0, 8)}.ics`;
}
