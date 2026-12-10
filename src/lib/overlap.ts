// 장면 소재 중복 검사(토큰 중복률) — 순수 함수
import { tokenize } from './chunking';

const COMMON = new Set(['나는', '내가', '나를', '내', '손', '발', '얼굴', '순간', '그것을', '그리고', '다시', '모든', '갑자기', '마침내', '바닥', '사이', '위로', '아래', '소리', '크게', '스스로', '하나', '사람']);

export function motifTokens(scene: string, exclude: string[] = []): Set<string> {
  const ex = new Set(exclude.flatMap((e) => tokenize(e)));
  return new Set(tokenize(scene).filter((t) => t.length >= 2 && !COMMON.has(t) && !ex.has(t)));
}

/** scene의 소재 토큰 중 다른 장면들과 겹치는 비율 */
export function overlapRatio(scene: string, others: string[], exclude: string[] = []): number {
  const mine = motifTokens(scene, exclude);
  if (!mine.size) return 0;
  const rest = new Set(others.flatMap((o) => [...motifTokens(o, exclude)]));
  let hit = 0;
  mine.forEach((t) => {
    if (rest.has(t)) hit++;
  });
  return hit / mine.size;
}

export const OVERLAP_LIMIT = 0.3;

/** 겹침이 30%를 넘는 장면의 인덱스 */
export function overlappingIndexes(scenes: string[], exclude: string[] = []): number[] {
  return scenes
    .map((s, i) => ({ i, r: s ? overlapRatio(s, scenes.filter((_, j) => j !== i), exclude) : 0 }))
    .filter((x) => x.r > OVERLAP_LIMIT)
    .map((x) => x.i);
}
