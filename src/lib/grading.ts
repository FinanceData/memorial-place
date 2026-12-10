// 주관식 키워드 채점 · 4지선다 보기 생성 — 순수 함수
import type { Chunk } from '../types';

const PUNCT = /[\s.,·・•\-–—_/\\()[\]{}<>'"“”‘’!?:;~=+*&^%$#@|`]/g;
const TAIL_PARTICLE = /(입니다|이에요|예요|이다|이요|에요|이고|이며|으로|은|는|이|가|을|를|의|에|와|과|도|만|요)$/;

/** 공백·문장부호 제거 + 소문자 + NFKC */
export function normalizeAnswer(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(PUNCT, '');
}

/** 문장 끝 조사·어미까지 떼어 낸 비교용 형태 */
export function normalizeLoose(s: string): string {
  let n = normalizeAnswer(s);
  for (let i = 0; i < 2 && n.length > 2; i++) n = n.replace(TAIL_PARTICLE, '');
  return n;
}

/** 괄호 앞의 핵심 표현: "물리 계층 (Physical Layer)" → "물리 계층". "—"·"="로 주제/내용이 나뉜 정답은 핵심 표현이 없다. */
export function answerHead(answer: string): string | null {
  const paren = answer.indexOf('(');
  const dash = answer.search(/[—=]/);
  if (paren > 0 && (dash < 0 || paren < dash)) return answer.slice(0, paren).trim();
  if (dash < 0) return answer.trim();
  return null;
}

export interface GradeResult {
  correct: boolean;
  reason: 'alias' | 'answer' | 'keywords' | 'none' | 'empty';
  matched: string[];
  needed: number;
}

export function gradeAnswer(input: string, chunk: Pick<Chunk, 'answer' | 'alias' | 'keywords'>): GradeResult {
  const needed = Math.min(2, Math.max(1, chunk.keywords.length));
  const raw = input.trim();
  if (!raw) return { correct: false, reason: 'empty', matched: [], needed };
  const n = normalizeAnswer(raw);
  const loose = normalizeLoose(raw);
  const matched = chunk.keywords.filter((k) => {
    const nk = normalizeAnswer(k);
    return nk.length > 0 && n.includes(nk);
  });
  if ((chunk.alias ?? []).some((a) => normalizeLoose(a) === loose)) return { correct: true, reason: 'alias', matched, needed };
  const head = answerHead(chunk.answer);
  const heads = [normalizeAnswer(chunk.answer), head ? normalizeAnswer(head) : ''].filter((h) => h.length >= 2);
  if (heads.some((h) => n.includes(h) || loose === h)) return { correct: true, reason: 'answer', matched, needed };
  if (matched.length >= needed) return { correct: true, reason: 'keywords', matched, needed };
  return { correct: false, reason: 'none', matched, needed };
}

/** 결정적 의사난수(mulberry32) */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], seed: number): T[] {
  const r = rng(seed);
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 4지선다: 정답 + 같은 세트의 다른 청크 정답 3개 */
export function buildChoices(target: Chunk, all: Chunk[], seed: number, count = 4): Chunk[] {
  const others = shuffle(all.filter((c) => c.id !== target.id), seed).slice(0, count - 1);
  return shuffle([target, ...others], seed + 7);
}
