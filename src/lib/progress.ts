// 진행·오답방·성공 지표 — 순수 함수
import type { Chunk, PalaceSet, PracticeLog } from '../types';
import { dueToday } from './schedule';

export const WRONG_CLEAR_STREAK = 3;

function logsFor(logs: PracticeLog[], chunkId: string): PracticeLog[] {
  return logs.filter((l) => l.chunkId === chunkId).sort((a, b) => a.at.localeCompare(b.at));
}

/** 마지막 오답 이후 연속 정답 수 (오답이 없으면 -1) */
export function streakAfterWrong(logs: PracticeLog[], chunkId: string): number {
  const ls = logsFor(logs, chunkId);
  let lastWrong = -1;
  ls.forEach((l, i) => {
    if (!l.correct) lastWrong = i;
  });
  if (lastWrong < 0) return -1;
  return ls.slice(lastWrong + 1).filter((l) => l.correct).length;
}

/** 오답방: 틀린 적이 있고, 그 뒤로 3회 연속 정답을 아직 못 채운 방 */
export function wrongRoomIds(set: Pick<PalaceSet, 'logs' | 'chunks'>): string[] {
  return [...set.chunks]
    .sort((a, b) => a.order - b.order)
    .filter((c) => {
      const s = streakAfterWrong(set.logs, c.id);
      return s >= 0 && s < WRONG_CLEAR_STREAK;
    })
    .map((c) => c.id);
}

/** 같은 방을 3회 연속 맞힌 횟수(연속 인출) */
export function streakCount(logs: PracticeLog[], chunks: Chunk[]): number {
  let total = 0;
  for (const c of chunks) {
    let run = 0;
    for (const l of logsFor(logs, c.id)) {
      run = l.correct ? run + 1 : 0;
      if (run === WRONG_CLEAR_STREAK) {
        total++;
        run = 0;
      }
    }
  }
  return total;
}

export interface SetStats {
  attempts: number;
  correct: number;
  rate: number; // 인출 성공률
  streaks: number; // 연속 인출
  wrongLeft: number; // 오답 잔량
  planDone: number;
  planTotal: number; // D-day 진행
}

export function setStats(set: PalaceSet): SetStats {
  const attempts = set.logs.length;
  const correct = set.logs.filter((l) => l.correct).length;
  return {
    attempts,
    correct,
    rate: attempts ? correct / attempts : 0,
    streaks: streakCount(set.logs, set.chunks),
    wrongLeft: wrongRoomIds(set).length,
    planDone: set.plan?.filter((p) => p.doneAt).length ?? 0,
    planTotal: set.plan?.length ?? 0,
  };
}

/** 오늘 인출할 방: 오늘 예정된 세션의 방 ∪ 오답방 */
export function roomsDueToday(set: PalaceSet, now: Date | string | number): string[] {
  const ids = new Set<string>();
  for (const s of dueToday(set.plan, now)) s.chunkIds.forEach((id) => ids.add(id));
  wrongRoomIds(set).forEach((id) => ids.add(id));
  return [...ids];
}

export function hasWalked(set: PalaceSet): boolean {
  return set.logs.some((l) => l.mode === 'walk');
}
