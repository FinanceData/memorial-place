import { describe, expect, it } from 'vitest';
import { buildIcs, escapeText, foldLine, icsFileName } from '../../src/lib/ics';
import { buildPlan } from '../../src/lib/schedule';
import { kstDateAt } from '../../src/lib/time';
import osi from '../../src/data/demo-osi7.json';

const BASE = kstDateAt('2026-12-10', 14, 0);
const set = { id: osi.id, title: osi.title, chunks: osi.chunks };
const plan = buildPlan({ setId: set.id, chunkIds: osi.chunks.map((c) => c.id), base: BASE, examDate: '2026-12-20' });
const ics = buildIcs(set, plan, BASE);

describe('ics', () => {
  it('VEVENT 5개 이상, SUMMARY에 세트명·회차', () => {
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBeGreaterThanOrEqual(5);
    expect(ics).toContain('SUMMARY:로키패스 1회차 — 정보처리기사 · OSI 7계층');
    expect(ics).toContain('UID:demo-osi7-5@locipass');
  });

  it('CRLF 줄바꿈, TZID=Asia/Seoul, VALARM, KST 시각', () => {
    expect(ics.includes('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '').includes('\n')).toBe(false);
    expect(ics).toContain('DTSTART;TZID=Asia/Seoul:20261210T141000');
    expect(ics).toContain('DTEND;TZID=Asia/Seoul:20261210T144000');
    expect(ics.match(/BEGIN:VALARM/g)?.length).toBe(5);
    expect(ics).toContain('TRIGGER:-PT10M');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('모든 줄이 75옥텟 이하이고, 접힌 줄은 공백으로 시작하며 펼치면 원문이 된다', () => {
    const enc = new TextEncoder();
    for (const line of ics.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75);
    const long = 'DESCRIPTION:' + '가나다라마바사아자차카타파하'.repeat(10);
    const folded = foldLine(long);
    expect(folded.split('\r\n').slice(1).every((l) => l.startsWith(' '))).toBe(true);
    expect(folded.replace(/\r\n /g, '')).toBe(long);
  });

  it('TEXT 이스케이프와 파일명', () => {
    expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\;c\\\\d\\ne');
    expect(icsFileName('demo-osi7', BASE)).toBe('locipass-demo-osi7-20261210.ics');
  });
});
