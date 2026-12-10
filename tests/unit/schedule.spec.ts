import { describe, expect, it } from 'vitest';
import { addWrongSessions, buildPlan, completeDue, computeDueTimes, dueToday, examLimit, MIN_GAP } from '../../src/lib/schedule';
import { DAY, MIN, formatKstDateTime, kstDateAt } from '../../src/lib/time';

const BASE = kstDateAt('2026-12-10', 14, 0); // 2026-12-10 14:00 KST
const ids = ['c1', 'c2', 'c3'];

describe('schedule', () => {
  it('시험일이 없으면 10분·1일·3일·7일·42일 5세션', () => {
    const plan = buildPlan({ setId: 'x', chunkIds: ids, base: BASE });
    expect(plan).toHaveLength(5);
    expect(plan.map((p) => p.label)).toEqual(['10분 뒤', '1일 뒤', '3일 뒤', '7일 뒤', '6주 뒤']);
    const offs = plan.map((p) => new Date(p.dueAt).getTime() - BASE.getTime());
    expect(offs).toEqual([10 * MIN, DAY, 3 * DAY, 7 * DAY, 42 * DAY]);
    expect(formatKstDateTime(plan[0].dueAt)).toBe('2026-12-10 (목) 14:10');
  });

  it('시험일이 충분히 멀면 압축하지 않는다', () => {
    const r = computeDueTimes(BASE.getTime(), '2027-03-01');
    expect(r.compressed).toBe(false);
  });

  it('D-5면 앞 세션은 그대로, 넘치는 세션을 시험 전날 21:00까지 비례 압축한다', () => {
    const r = computeDueTimes(BASE.getTime(), '2026-12-15');
    expect(r.mode).toBe('compressed');
    expect(r.times.slice(0, 3)).toEqual([BASE.getTime() + 10 * MIN, BASE.getTime() + DAY, BASE.getTime() + 3 * DAY]);
    expect(r.times[4]).toBe(examLimit('2026-12-15'));
    expect(formatKstDateTime(r.times[4])).toBe('2026-12-14 (월) 21:00');
    for (let i = 1; i < 5; i++) expect(r.times[i] - r.times[i - 1]).toBeGreaterThanOrEqual(MIN_GAP);
  });

  it('시험이 내일이어도 5세션이 순서대로, 최소 10분 간격으로 시험 전 안에 들어간다', () => {
    const r = computeDueTimes(BASE.getTime(), '2026-12-11');
    expect(r.compressed).toBe(true);
    expect(r.times[4]).toBeLessThanOrEqual(examLimit('2026-12-11'));
    for (let i = 1; i < 5; i++) expect(r.times[i] - r.times[i - 1]).toBeGreaterThanOrEqual(MIN_GAP);
  });

  it('D-day를 바꾸면 다시 계산하되 완료 표시는 유지한다', () => {
    const p1 = buildPlan({ setId: 'x', chunkIds: ids, base: BASE });
    p1[0].doneAt = new Date(BASE.getTime() + 11 * MIN).toISOString();
    const p2 = buildPlan({ setId: 'x', chunkIds: ids, base: BASE, examDate: '2026-12-15', previous: p1 });
    expect(p2[0].doneAt).toBe(p1[0].doneAt);
    expect(p2[4].dueAt).not.toBe(p1[4].dueAt);
  });

  it('오답이면 +10분·+1일 임시 세션을 추가하고, 이미 있으면 유지·가까우면 합친다', () => {
    let plan = buildPlan({ setId: 'x', chunkIds: ids, base: BASE });
    plan = addWrongSessions(plan, 'x', 'c2', BASE);
    expect(plan).toHaveLength(7);
    expect(plan[5].label).toBe('오답 · 10분 뒤');
    expect(plan[5].chunkIds).toEqual(['c2']);
    plan = addWrongSessions(plan, 'x', 'c2', BASE.getTime() + MIN);
    expect(plan).toHaveLength(7);
    plan = addWrongSessions(plan, 'x', 'c3', BASE.getTime() + 2 * MIN);
    expect(plan).toHaveLength(7);
    expect(plan[5].chunkIds).toEqual(['c2', 'c3']);
  });

  it('오늘 할 세션과 걷기 완료 처리', () => {
    const plan = buildPlan({ setId: 'x', chunkIds: ids, base: BASE });
    expect(dueToday(plan, BASE).map((p) => p.index)).toEqual([1]);
    const done = completeDue(plan, BASE.getTime() + 12 * MIN, ids);
    expect(done[0].doneAt).toBeTruthy();
    expect(done[1].doneAt).toBeUndefined();
  });
});
