// KST(UTC+9, 서머타임 없음) 기준 날짜 유틸 — 순수 함수
export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const MIN = 60 * 1000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

export interface KstParts { y: number; m: number; d: number; hh: number; mm: number; ss: number; dow: number }

export function toDate(v: Date | string | number): Date {
  return v instanceof Date ? v : new Date(v);
}

export function kstParts(v: Date | string | number): KstParts {
  const t = new Date(toDate(v).getTime() + KST_OFFSET_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), hh: t.getUTCHours(), mm: t.getUTCMinutes(), ss: t.getUTCSeconds(), dow: t.getUTCDay() };
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** "2026-12-20" */
export function kstYmd(v: Date | string | number): string {
  const p = kstParts(v);
  return `${p.y}-${p2(p.m)}-${p2(p.d)}`;
}

/** "2026-12-20 (일)" */
export function formatKstDate(v: Date | string | number): string {
  const p = kstParts(v);
  return `${p.y}-${p2(p.m)}-${p2(p.d)} (${DOW[p.dow]})`;
}

/** "14:05" */
export function formatKstTime(v: Date | string | number): string {
  const p = kstParts(v);
  return `${p2(p.hh)}:${p2(p.mm)}`;
}

/** "2026-12-20 (일) 14:05" */
export function formatKstDateTime(v: Date | string | number): string {
  return `${formatKstDate(v)} ${formatKstTime(v)}`;
}

/** "2026-12-20" (KST 달력 날짜)의 hh:mm KST 시각 */
export function kstDateAt(ymd: string, hh = 0, mm = 0): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) throw new Error(`날짜 형식이 아닙니다: ${ymd}`);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], hh, mm) - KST_OFFSET_MS);
}

export function isYmd(s: string | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = kstDateAt(s);
  return !Number.isNaN(d.getTime()) && kstYmd(d) === s;
}

/** 오늘(KST) 23:59:59.999 */
export function endOfKstDay(v: Date | string | number): Date {
  return new Date(kstDateAt(kstYmd(v), 0, 0).getTime() + DAY - 1);
}

/** 시험일까지 남은 날 수(KST 달력 기준). 오늘이 시험일이면 0, 지났으면 음수 */
export function dDay(examDate: string, now: Date | string | number): number {
  return Math.round((kstDateAt(examDate).getTime() - kstDateAt(kstYmd(now)).getTime()) / DAY);
}

export function dDayLabel(examDate: string, now: Date | string | number): string {
  const n = dDay(examDate, now);
  return n > 0 ? `D-${n}` : n === 0 ? 'D-day' : `D+${-n}`;
}

/** "10분 뒤", "3시간 뒤", "2일 뒤", "지남" */
export function relativeFromNow(v: Date | string | number, now: Date | string | number): string {
  const diff = toDate(v).getTime() - toDate(now).getTime();
  const abs = Math.abs(diff);
  const word = diff >= 0 ? '뒤' : '전';
  if (abs < MIN) return diff >= 0 ? '곧' : '방금';
  if (abs < HOUR) return `${Math.round(abs / MIN)}분 ${word}`;
  if (abs < DAY) return `${Math.round(abs / HOUR)}시간 ${word}`;
  return `${Math.round(abs / DAY)}일 ${word}`;
}
