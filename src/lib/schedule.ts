// 간격 반복 · D-day 역산 복습 스케줄 — 순수 함수
import type { PlanSession } from '../types';
import { DAY, HOUR, MIN, endOfKstDay, kstDateAt } from './time';

export const STEPS = [
  { label: '10분 뒤', ms: 10 * MIN },
  { label: '1일 뒤', ms: DAY },
  { label: '3일 뒤', ms: 3 * DAY },
  { label: '7일 뒤', ms: 7 * DAY },
  { label: '6주 뒤', ms: 42 * DAY },
] as const;
export const MIN_GAP = 10 * MIN;
export const SESSION_MINUTES = 30;
export const WRONG_STEPS = [
  { label: '오답 · 10분 뒤', ms: 10 * MIN, mergeWithin: 30 * MIN },
  { label: '오답 · 1일 뒤', ms: DAY, mergeWithin: 3 * HOUR },
] as const;

/** 마지막 세션의 상한: 시험 전날 21:00 KST (시험일 21:00을 절대 넘지 않는다) */
export function examLimit(examDate: string): number {
  return kstDateAt(examDate, 21, 0).getTime() - DAY;
}

/** 간격 g_i ∝ Δ_i 를 유지하면서 합이 W, 각 간격 ≥ MIN_GAP 이 되게 배분(물 채우기) */
function distribute(deltas: number[], W: number): number[] {
  const g = new Array<number>(deltas.length).fill(0);
  const fixed = new Set<number>();
  for (let guard = 0; guard <= deltas.length; guard++) {
    const free = deltas.map((_, i) => i).filter((i) => !fixed.has(i));
    const wFree = W - fixed.size * MIN_GAP;
    const sum = free.reduce((s, i) => s + deltas[i], 0);
    let again = false;
    for (const i of free) {
      g[i] = sum > 0 ? (wFree * deltas[i]) / sum : wFree / free.length;
      if (g[i] < MIN_GAP) {
        fixed.add(i);
        again = true;
      }
    }
    for (const i of fixed) g[i] = MIN_GAP;
    if (!again) break;
  }
  return g;
}

export interface DueTimes {
  times: number[];
  compressed: boolean;
  /** 'none' | 'compressed'(시험 전날까지 압축) | 'examDay'(시험 당일까지 압축) | 'overflow'(시험일을 넘김: 시간이 부족) */
  mode: 'none' | 'compressed' | 'examDay' | 'overflow';
}

/** base 시각에서 5세션 시각을 계산하고, 시험일이 있으면 상한 안으로 압축한다 */
export function computeDueTimes(base: number, examDate?: string): DueTimes {
  const offsets = STEPS.map((s) => s.ms);
  const n = offsets.length;
  const plain = offsets.map((o) => base + o);
  if (!examDate) return { times: plain, compressed: false, mode: 'none' };
  const fit = (limit: number): number[] | null => {
    if (plain[n - 1] <= limit) return plain;
    const firstOver = plain.findIndex((t) => t > limit);
    for (let k = firstOver; k >= 0; k--) {
      const start = k > 0 ? plain[k - 1] : base;
      const o0 = k > 0 ? offsets[k - 1] : 0;
      const W = limit - start;
      if (W < (n - k) * MIN_GAP) continue;
      const deltas = offsets.slice(k).map((o, i) => o - (i === 0 ? o0 : offsets[k + i - 1]));
      const gaps = distribute(deltas, W);
      const out = plain.slice(0, k);
      let t = start;
      for (const g of gaps) {
        t += g;
        out.push(Math.round(t));
      }
      return out;
    }
    return null;
  };
  const limit = examLimit(examDate);
  if (plain[n - 1] <= limit) return { times: plain, compressed: false, mode: 'none' };
  const a = fit(limit);
  if (a) return { times: a, compressed: true, mode: 'compressed' };
  const b = fit(limit + DAY);
  if (b) return { times: b, compressed: true, mode: 'examDay' };
  return { times: offsets.map((_, i) => base + (i + 1) * MIN_GAP), compressed: true, mode: 'overflow' };
}

export interface BuildPlanInput {
  setId: string;
  chunkIds: string[];
  base: Date | string | number;
  examDate?: string;
  previous?: PlanSession[];
}

/** 5세션 계획. D-day가 바뀌면 전체를 다시 계산하고, 완료 표시(doneAt)와 오답 임시 세션은 유지한다 */
export function buildPlan({ setId, chunkIds, base, examDate, previous }: BuildPlanInput): PlanSession[] {
  const b = new Date(base).getTime();
  const { times } = computeDueTimes(b, examDate);
  const main: PlanSession[] = STEPS.map((s, i) => {
    const prev = previous?.find((p) => p.index === i + 1);
    return {
      id: `${setId}-p${i + 1}`,
      index: i + 1,
      label: s.label,
      dueAt: new Date(times[i]).toISOString(),
      ...(prev?.doneAt ? { doneAt: prev.doneAt } : {}),
      chunkIds: [...chunkIds],
    };
  });
  const extras = (previous ?? []).filter((p) => p.index > STEPS.length);
  return [...main, ...extras];
}

/** 오답 발생 시 그 청크에 [+10분, +1일] 임시 세션을 추가(이미 있으면 유지, 가까운 임시 세션이 있으면 합친다) */
export function addWrongSessions(plan: PlanSession[], setId: string, chunkId: string, at: Date | string | number): PlanSession[] {
  const t = new Date(at).getTime();
  let next = plan.map((p) => ({ ...p, chunkIds: [...p.chunkIds] }));
  for (const step of WRONG_STEPS) {
    const target = t + step.ms;
    const pending = next.filter((p) => p.index > STEPS.length && !p.doneAt && p.label === step.label);
    if (pending.some((p) => p.chunkIds.includes(chunkId))) continue;
    const near = pending.find((p) => Math.abs(new Date(p.dueAt).getTime() - target) <= step.mergeWithin);
    if (near) {
      near.chunkIds.push(chunkId);
      continue;
    }
    const index = Math.max(STEPS.length, ...next.map((p) => p.index)) + 1;
    next = [...next, { id: `${setId}-p${index}`, index, label: step.label, dueAt: new Date(target).toISOString(), chunkIds: [chunkId] }];
  }
  return next;
}

export function sortPlan(plan: PlanSession[]): PlanSession[] {
  return [...plan].sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.index - b.index);
}

/** 오늘(KST) 안에 해야 하는, 아직 안 한 세션 */
export function dueToday(plan: PlanSession[] | undefined, now: Date | string | number): PlanSession[] {
  const end = endOfKstDay(now).getTime();
  return sortPlan(plan ?? []).filter((p) => !p.doneAt && new Date(p.dueAt).getTime() <= end);
}

export function nextPending(plan: PlanSession[] | undefined, now: Date | string | number): PlanSession | undefined {
  const t = new Date(now).getTime();
  return sortPlan(plan ?? []).find((p) => !p.doneAt && new Date(p.dueAt).getTime() >= t - 30 * MIN);
}

/** 걷기를 마치면 시각이 된(또는 30분 안에 올) 세션을 완료 처리 */
export function completeDue(plan: PlanSession[], now: Date | string | number, walkedChunkIds: string[]): PlanSession[] {
  const t = new Date(now).getTime();
  const walked = new Set(walkedChunkIds);
  return plan.map((p) =>
    !p.doneAt && new Date(p.dueAt).getTime() <= t + 30 * MIN && p.chunkIds.every((c) => walked.has(c))
      ? { ...p, doneAt: new Date(t).toISOString() }
      : p,
  );
}

export function planProgress(plan: PlanSession[] | undefined): { done: number; total: number; ratio: number } {
  const total = plan?.length ?? 0;
  const done = plan?.filter((p) => p.doneAt).length ?? 0;
  return { done, total, ratio: total ? done / total : 0 };
}
