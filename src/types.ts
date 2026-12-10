// src/types.ts — 정본 스키마(docs/contract.md). 이름·필드명을 바꾸지 않는다.
export type Id = string;

export interface Station {
  id: Id;            // "s1"...
  order: number;     // 1-based
  name: string;      // "현관" (<=20자)
  note?: string;     // 한 줄 설명
}

export interface Palace {
  templateId: 'home-10' | 'commute-subway' | 'office-10' | 'custom';
  name: string;
  stations: Station[];
  reason?: string;
}

export interface Chunk {
  id: Id;                 // "c1"...
  order: number;
  stationId: Id;
  answer: string;         // 사용자가 맞혀야 하는 정답 문장
  alias?: string[];       // 정답 인정 표현
  keywords: string[];     // 채점용 키워드(2개 이상 포함 = 정답)
  hint?: string;
  scene: string;          // 지점 장면(과장+움직임+감정, 2~3문장)
  link?: string;          // 다음 지점으로 넘어가는 연결 문장
  examPoint?: string;     // 채점 후에만 노출
  needsUnderstanding?: boolean; // 이해형 청크 경고
  tags?: string[];
}

export interface CardState {
  chunkId: Id;
  flipped: boolean;
  edits?: { scene?: string; answer?: string };
}

export interface PracticeLog {
  id: Id;
  chunkId: Id;
  mode: 'walk' | 'quiz' | 'skip' | 'wrong';
  correct: boolean;
  at: string;             // ISO
  latencyMs?: number;
}

export interface PlanSession {
  id: Id;
  index: number;          // 1..5 (오답 임시 세션은 6부터)
  label: string;          // "10분 뒤", "1일 뒤"...
  dueAt: string;          // ISO (KST 계산)
  doneAt?: string;
  chunkIds: Id[];         // 그 회차에 인출할 방
}

export interface PalaceSet {
  id: Id;
  title: string;
  subtitle?: string;
  exam?: string;
  topic?: string;
  lang: 'ko';
  version: 1;
  builtIn: boolean;
  sourceNote?: string;
  createdAt: string;
  updatedAt: string;
  examDate?: string;      // "2026-12-20"
  palace: Palace;
  chunks: Chunk[];
  logs: PracticeLog[];
  plan?: PlanSession[];
}

export interface Settings {
  // 'claude'는 Claude 아티팩트(Claude 사이트)로 배포됐을 때만 나타나는 확장값이다(키 불필요).
  provider: 'demo' | 'openai' | 'gemini' | 'compat' | 'claude';
  model: string;          // openai: gpt-4o-mini / gemini: gemini-2.5-flash / compat: 자유
  apiKey?: string;        // localStorage 전용, UI에서는 마스킹
  baseUrl?: string;       // compat 전용 (예: http://localhost:11434/v1)
  notify: boolean;
  reducedMotion: boolean;
}

/** 홈 목록용 경량 인덱스 (lp.setIndex.v1) */
export interface SetIndexEntry {
  id: Id;
  title: string;
  updatedAt: string;
  builtIn: boolean;
}
