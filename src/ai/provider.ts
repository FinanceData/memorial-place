// AI 레이어 진입점 — BYOK(OpenAI·Gemini·OpenAI 호환) + Claude(아티팩트) + 데모(규칙 기반) 폴백
import type { Chunk, Settings, Station } from '../types';
import { AiError } from './errors';
import { openaiComplete } from './openai';
import { geminiComplete } from './gemini';
import { compatComplete } from './compat';
import { claudeComplete } from './claude';
import { parseAndValidate, type RawChunk } from './validate';
import { FALLBACK_SKELETON_WORDS, fallbackAnalyze, fallbackScene, fallbackScenes } from './fallback';
import { PROMPTS, fill } from './prompts';
import { motifTokens, overlappingIndexes } from '../lib/overlap';

export interface AnalyzeInput { text: string; exam?: string; maxChunks: number; language: 'ko' }
export interface SceneInput { chunks: { order: number; answer: string; hint?: string }[]; stations: Station[]; tone: 'vivid' }

export interface GenOptions {
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  seed?: number;
  /** 규칙 기반으로 대신 채운 경우 등 사용자에게 알릴 메모 */
  onNote?: (note: string) => void;
}

export const BATCH = 5;

export function isLive(s: Settings): boolean {
  return s.provider !== 'demo';
}

async function complete(system: string, user: string, s: Settings, signal?: AbortSignal): Promise<string> {
  switch (s.provider) {
    case 'openai':
      return openaiComplete(system, user, s, signal);
    case 'gemini':
      return geminiComplete(system, user, s, signal);
    case 'compat':
      return compatComplete(system, user, s, signal);
    case 'claude':
      return claudeComplete(system, user, signal);
    default:
      throw new AiError('nokey', '데모 모드');
  }
}

/** 스키마 검증 실패 시 repair 프롬프트로 1회 복구, 또 실패하면 parse 에러 */
async function completeValidated(system: string, user: string, s: Settings, mode: 'analyze' | 'scene', signal?: AbortSignal): Promise<RawChunk[]> {
  const raw = await complete(system, user, s, signal);
  const v = parseAndValidate(raw, mode);
  if (v.ok) return v.chunks;
  const raw2 = await complete(system, fill(PROMPTS.repair, { error: v.error, raw: raw.slice(0, 1500) }), s, signal);
  const v2 = parseAndValidate(raw2, mode);
  if (v2.ok) return v2.chunks;
  throw new AiError('parse', v2.error);
}

/** 연결 테스트(설정 화면) — 짧은 요청 1회 */
export async function testConnection(s: Settings, signal?: AbortSignal): Promise<void> {
  const raw = await complete('JSON으로만 답한다.', '{"chunks":[{"order":1,"answer":"연결 확인","keywords":["연결","확인"]}]} 를 그대로 출력하라.', s, signal);
  if (!raw) throw new AiError('parse', '빈 응답');
}

/** 자료 → 암기 청크 */
export async function analyzeChunks(input: AnalyzeInput, s: Settings, opts: GenOptions = {}): Promise<Chunk[]> {
  if (!isLive(s)) return fallbackAnalyze(input.text, input.maxChunks);
  try {
    const user = fill(PROMPTS.userAnalyze, {
      exam: input.exam || '(미입력)',
      maxChunks: String(Math.min(20, Math.max(1, input.maxChunks))),
      stations: '(다음 단계에서 지점을 고른다 — 순서대로 배정)',
      text: input.text,
    });
    const raw = await completeValidated(PROMPTS.systemScene, user, s, 'analyze', opts.signal);
    return raw
      .sort((a, b) => a.order - b.order)
      .slice(0, input.maxChunks)
      .map((c, i): Chunk => ({
        id: `c${i + 1}`,
        order: i + 1,
        stationId: '',
        answer: c.answer,
        keywords: c.keywords.slice(0, 5),
        hint: c.hint,
        scene: '',
        link: '',
        examPoint: c.examPoint,
        needsUnderstanding: c.needsUnderstanding || undefined,
        tags: [],
      }));
  } catch (e) {
    if (e instanceof AiError && e.kind === 'parse') {
      opts.onNote?.('AI 응답 형식이 두 번 맞지 않아 규칙 기반으로 분해했습니다.');
      return fallbackAnalyze(input.text, input.maxChunks);
    }
    throw e;
  }
}

function sceneUser(batch: SceneInput['chunks'], stations: Station[], previousScene: string, used: string[]): string {
  return fill(PROMPTS.userScene, {
    stationList: stations.map((st) => `${st.order} ${st.name}`).join(' / '),
    previousScene: previousScene || '(첫 지점)',
    chunkList: batch.map((c, i) => JSON.stringify({ order: c.order, stationId: stations[i]?.id ?? '', answer: c.answer, hint: c.hint ?? '' })).join('\n'),
    usedMotifs: used.length ? used.slice(-40).join(', ') : '(없음)',
  });
}

const SYSTEM_WITH_SHOT = () => `${PROMPTS.systemScene}\n\n${PROMPTS.fewShot}`;

/** 청크 → 지점 장면(+연결 문장). 5개씩 나눠 요청하고 진행률을 알린다. 중간에 끊기면 partial을 실어 던진다 */
export async function generateScenes(input: SceneInput, s: Settings, opts: GenOptions = {}): Promise<Partial<Chunk>[]> {
  const seed = opts.seed ?? Date.now() % 100000;
  const stations = [...input.stations].sort((a, b) => a.order - b.order);
  const total = input.chunks.length;
  const keywordsOf = (c: SceneInput['chunks'][number]) => (c as { keywords?: string[] }).keywords ?? [];
  if (!isLive(s)) {
    const res = fallbackScenes(input.chunks.map((c) => ({ ...c, keywords: keywordsOf(c) })), stations, seed);
    opts.onProgress?.(total, total);
    return res.map((r, i) => ({ order: r.order, stationId: stations[i]?.id, scene: r.scene, link: r.link }));
  }
  const out: Partial<Chunk>[] = [];
  const used: string[] = [];
  for (let i = 0; i < total; i += BATCH) {
    const batch = input.chunks.slice(i, i + BATCH);
    const bst = stations.slice(i, i + BATCH);
    try {
      const raw = await completeValidated(SYSTEM_WITH_SHOT(), sceneUser(batch, bst, out.at(-1)?.scene ?? '', used), s, 'scene', opts.signal);
      batch.forEach((c, k) => {
        const hit = raw.find((r) => r.order === c.order) ?? raw[k];
        const scene = hit?.scene ?? fallbackScene({ ...c, keywords: keywordsOf(c) }, bst[k] ?? { name: '' }, seed).scene;
        out.push({ order: c.order, stationId: bst[k]?.id, scene, link: i + k === total - 1 ? '' : hit?.link ?? '' });
        used.push(...motifTokens(scene, [bst[k]?.name ?? '']));
      });
    } catch (e) {
      if (e instanceof AiError && e.kind === 'parse') {
        opts.onNote?.('일부 장면은 AI 응답 형식이 맞지 않아 규칙 기반으로 만들었습니다.');
        batch.forEach((c, k) => {
          const f = fallbackScene({ ...c, keywords: keywordsOf(c) }, bst[k] ?? { name: '' }, seed, i + k < total - 1 ? stations[i + k + 1] : undefined);
          out.push({ order: c.order, stationId: bst[k]?.id, ...f });
        });
      } else {
        const err = e instanceof AiError ? e : new AiError('network', String(e));
        err.partial = out;
        throw err;
      }
    }
    opts.onProgress?.(out.length, total);
  }
  // 겹치기 방지: 소재 중복률 30% 초과 장면은 1회만 다시 만든다(최대 3개)
  const flagged = overlappingIndexes(out.map((o) => o.scene ?? ''), [...stations.map((st) => st.name), ...FALLBACK_SKELETON_WORDS]).slice(0, 3);
  for (const idx of flagged) {
    try {
      const c = input.chunks[idx];
      const others = out.filter((_, j) => j !== idx).flatMap((o) => [...motifTokens(o.scene ?? '')]);
      const raw = await completeValidated(SYSTEM_WITH_SHOT(), sceneUser([c], [stations[idx]], out[idx - 1]?.scene ?? '', others), s, 'scene', opts.signal);
      if (raw[0]?.scene) out[idx] = { ...out[idx], scene: raw[0].scene, link: idx === total - 1 ? '' : raw[0].link ?? out[idx].link };
    } catch {
      /* 그대로 두고 카드에서 '이 지점만 다시 만들기'를 보여 준다 */
    }
  }
  return out;
}

/** 카드 한 장 다시 만들기 */
export async function regenerateOne(chunk: Chunk, station: Station, next: Station | undefined, others: Chunk[], s: Settings, seed: number, signal?: AbortSignal): Promise<{ scene: string; link: string }> {
  if (!isLive(s)) return fallbackScene(chunk, station, seed, next);
  const used = others.filter((o) => o.id !== chunk.id).flatMap((o) => [...motifTokens(o.scene)]);
  const raw = await completeValidated(SYSTEM_WITH_SHOT(), sceneUser([{ order: chunk.order, answer: chunk.answer, hint: chunk.hint }], [station], '', used), s, 'scene', signal);
  return { scene: raw[0]?.scene ?? chunk.scene, link: next ? raw[0]?.link || chunk.link || '' : '' };
}
