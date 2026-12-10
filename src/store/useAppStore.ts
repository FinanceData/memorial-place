// 전역 스토어(Zustand 1개). 쓰기는 항상 updatedAt 갱신 + 인덱스 동기화.
import { create } from 'zustand';
import type { Chunk, PalaceSet, PracticeLog, SetIndexEntry, Settings } from '../types';
import osi from '../data/demo-osi7.json';
import finance from '../data/demo-finance10.json';
import history from '../data/demo-history10.json';
import {
  KEYS, backupBroken, deleteSetRaw, detectStorage, loadIndex, loadSettings, migrateSet, readLocal, readSetRaw,
  saveIndex, saveSettings, storageMode, wipeAll, writeLocal, writeSetRaw, type StorageMode,
} from './persistence';
import { addWrongSessions, buildPlan, completeDue } from '../lib/schedule';

export const BUILTIN: PalaceSet[] = [osi as PalaceSet, finance as PalaceSet, history as PalaceSet];
export const BUILTIN_IDS = new Set(BUILTIN.map((b) => b.id));
export const builtinById = (id: string) => BUILTIN.find((b) => b.id === id);

export interface Banner {
  id: number;
  kind: 'info' | 'warn' | 'error' | 'success';
  text: string;
  action?: { label: string; to?: string; run?: () => void };
}

/** 같은 세트에 대한 쓰기를 한 줄로 세운다(걷기 기록과 완주 처리가 서로 덮어쓰지 않게) */
const queues: Record<string, Promise<unknown>> = {};
function serial<T>(key: string, job: () => Promise<T>): Promise<T> {
  const run = (queues[key] ?? Promise.resolve()).then(job, job);
  queues[key] = run.catch(() => undefined);
  return run;
}

const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const nowIso = () => new Date().toISOString();

interface AppState {
  ready: boolean;
  storage: StorageMode;
  settings: Settings;
  index: SetIndexEntry[];
  sets: Record<string, PalaceSet>;
  lastSetId: string;
  banner: Banner | null;
  init: () => Promise<void>;
  showBanner: (b: Omit<Banner, 'id'> | null) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  loadSet: (id: string) => Promise<PalaceSet | null>;
  loadAll: () => Promise<PalaceSet[]>;
  saveSet: (set: PalaceSet) => Promise<void>;
  createSet: (s: Omit<PalaceSet, 'id' | 'createdAt' | 'updatedAt' | 'lang' | 'version' | 'builtIn' | 'logs'>) => Promise<PalaceSet>;
  duplicateSet: (id: string) => Promise<PalaceSet | null>;
  deleteSet: (id: string) => Promise<void>;
  setLast: (id: string) => void;
  logPractice: (setId: string, entries: Omit<PracticeLog, 'id' | 'at'>[]) => Promise<void>;
  completeWalk: (setId: string, chunkIds: string[]) => Promise<void>;
  setExamDate: (setId: string, examDate: string | undefined) => Promise<void>;
  ensurePlan: (setId: string) => Promise<void>;
  toggleSession: (setId: string, sessionId: string) => Promise<void>;
  updateChunk: (setId: string, chunkId: string, patch: Partial<Chunk>) => Promise<void>;
  updateChunks: (setId: string, chunks: Chunk[]) => Promise<void>;
  exportData: () => Promise<string>;
  importData: (json: string) => Promise<number>;
  wipe: () => Promise<void>;
}

function mergeBuiltin(base: PalaceSet, stored: PalaceSet | null): PalaceSet {
  return {
    ...base,
    logs: stored?.logs ?? [],
    plan: stored?.plan,
    examDate: stored?.examDate,
    updatedAt: stored?.updatedAt ?? base.updatedAt,
  };
}

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  storage: 'memory',
  settings: loadSettings(),
  index: [],
  sets: {},
  lastSetId: 'demo-osi7',
  banner: null,

  init: async () => {
    const mode = await detectStorage();
    const index = loadIndex();
    const lastSetId = readLocal<string>(KEYS.lastSet, 'demo-osi7');
    set({ ready: true, storage: mode, index, lastSetId, settings: loadSettings() });
    if (mode === 'memory') {
      get().showBanner({ kind: 'warn', text: '이 브라우저에서는 저장소를 쓸 수 없어 새로고침하면 진행 기록이 사라집니다. 일정은 .ics로 내보내 두세요.' });
    } else if (mode === 'local' && typeof indexedDB !== 'undefined' && !new URLSearchParams(location.search).get('storage')) {
      get().showBanner({ kind: 'info', text: 'IndexedDB를 쓸 수 없어 localStorage에 저장합니다(용량이 작습니다).' });
    }
  },

  showBanner: (b) => set({ banner: b ? { ...b, id: Date.now() } : null }),

  updateSettings: (patch) => {
    const settings = { ...get().settings, ...patch };
    saveSettings(settings);
    set({ settings });
  },

  loadSet: async (id) => {
    const cached = get().sets[id];
    if (cached) return cached;
    let raw: unknown = null;
    try {
      raw = await readSetRaw(id);
    } catch {
      raw = null;
    }
    const base = builtinById(id);
    let loaded: PalaceSet | null = null;
    if (base) {
      loaded = mergeBuiltin(base, migrateSet(raw));
    } else if (raw) {
      loaded = migrateSet(raw);
      if (!loaded) {
        await backupBroken(id, raw);
        get().showBanner({ kind: 'error', text: '저장된 세트를 읽지 못해 원본을 백업(.bak)하고 건너뛰었습니다.' });
      }
    }
    if (loaded) set((st) => ({ sets: { ...st.sets, [id]: loaded! } }));
    return loaded;
  },

  loadAll: async () => {
    const ids = new Set([...BUILTIN.map((b) => b.id), ...get().index.map((i) => i.id)]);
    const out: PalaceSet[] = [];
    for (const id of ids) {
      const s = await get().loadSet(id);
      if (s) out.push(s);
    }
    return out;
  },

  saveSet: async (s) => {
    const next = { ...s, updatedAt: nowIso() };
    set((st) => ({ sets: { ...st.sets, [next.id]: next } }));
    const where = await writeSetRaw(next);
    const index = get().index.filter((i) => i.id !== next.id);
    index.unshift({ id: next.id, title: next.title, updatedAt: next.updatedAt, builtIn: next.builtIn });
    saveIndex(index);
    set({ index });
    if (where !== storageMode() && where === 'memory') {
      get().showBanner({ kind: 'warn', text: '저장 공간이 부족해 이번 기록은 이 탭에만 남습니다. 설정 › 데이터 내보내기로 백업하세요.' });
    }
  },

  createSet: async (input) => {
    const s: PalaceSet = { ...input, id: uid('u-'), lang: 'ko', version: 1, builtIn: false, createdAt: nowIso(), updatedAt: nowIso(), logs: [] };
    await get().saveSet(s);
    get().setLast(s.id);
    return s;
  },

  duplicateSet: async (id) => {
    const src = await get().loadSet(id);
    if (!src) return null;
    const copy = await get().createSet({
      title: `${src.title} (내 세트)`,
      subtitle: src.subtitle,
      exam: src.exam,
      topic: src.topic,
      sourceNote: src.builtIn ? `내장 데모 "${src.title}"를 복제했습니다. ${src.sourceNote ?? ''}`.trim() : src.sourceNote,
      examDate: src.examDate,
      palace: JSON.parse(JSON.stringify(src.palace)),
      chunks: JSON.parse(JSON.stringify(src.chunks)),
    });
    return copy;
  },

  deleteSet: async (id) => {
    await deleteSetRaw(id);
    const index = get().index.filter((i) => i.id !== id);
    saveIndex(index);
    set((st) => {
      const sets = { ...st.sets };
      delete sets[id];
      return { index, sets, lastSetId: st.lastSetId === id ? 'demo-osi7' : st.lastSetId };
    });
  },

  setLast: (id) => {
    writeLocal(KEYS.lastSet, id);
    set({ lastSetId: id });
  },

  logPractice: (setId, entries) => serial(setId, async () => {
    await get().loadSet(setId);
    const s = get().sets[setId];
    if (!s) return;
    const at = nowIso();
    const logs = [...s.logs, ...entries.map((e) => ({ ...e, id: uid('l'), at }))];
    let plan = s.plan;
    for (const e of entries) {
      if (!e.correct) {
        plan = addWrongSessions(plan ?? buildPlan({ setId, chunkIds: s.chunks.map((c) => c.id), base: at, examDate: s.examDate }), setId, e.chunkId, at);
      }
    }
    await get().saveSet({ ...s, logs, plan });
  }),

  completeWalk: (setId, chunkIds) => serial(setId, async () => {
    await get().loadSet(setId);
    const s = get().sets[setId];
    if (!s) return;
    const now = new Date();
    // 기준: 첫 걷기 완료 시각 — 계획이 없으면 지금 만든다
    let plan = s.plan ?? buildPlan({ setId, chunkIds: s.chunks.map((c) => c.id), base: now, examDate: s.examDate });
    plan = completeDue(plan, now, chunkIds);
    await get().saveSet({ ...s, plan });
  }),

  setExamDate: (setId, examDate) => serial(setId, async () => {
    await get().loadSet(setId);
    const s = get().sets[setId];
    if (!s) return;
    const base = s.plan?.find((p) => p.index === 1)
      ? new Date(new Date(s.plan.find((p) => p.index === 1)!.dueAt).getTime() - 10 * 60 * 1000)
      : new Date();
    const plan = buildPlan({ setId, chunkIds: s.chunks.map((c) => c.id), base, examDate, previous: s.plan });
    await get().saveSet({ ...s, examDate, plan });
  }),

  ensurePlan: (setId) => serial(setId, async () => {
    await get().loadSet(setId);
    const s = get().sets[setId];
    if (!s || s.plan?.length) return;
    await get().saveSet({ ...s, plan: buildPlan({ setId, chunkIds: s.chunks.map((c) => c.id), base: new Date(), examDate: s.examDate }) });
  }),

  toggleSession: (setId, sessionId) => serial(setId, async () => {
    await get().loadSet(setId);
    const s = get().sets[setId];
    if (!s?.plan) return;
    const plan = s.plan.map((p) => (p.id === sessionId ? (p.doneAt ? { ...p, doneAt: undefined } : { ...p, doneAt: nowIso() }) : p));
    await get().saveSet({ ...s, plan });
  }),

  updateChunk: (setId, chunkId, patch) => serial(setId, async () => {
    await get().loadSet(setId);
    const s = get().sets[setId];
    if (!s || s.builtIn) return;
    await get().saveSet({ ...s, chunks: s.chunks.map((c) => (c.id === chunkId ? { ...c, ...patch } : c)) });
  }),

  updateChunks: (setId, chunks) => serial(setId, async () => {
    await get().loadSet(setId);
    const s = get().sets[setId];
    if (!s || s.builtIn) return;
    await get().saveSet({ ...s, chunks });
  }),

  exportData: async () => {
    const all = await get().loadAll();
    const { apiKey: _omit, ...settings } = get().settings;
    void _omit;
    return JSON.stringify({ app: 'locipass', version: 1, exportedAt: nowIso(), settings, sets: all.filter((s) => !s.builtIn || s.logs.length || s.plan) }, null, 2);
  },

  importData: async (json) => {
    const data = JSON.parse(json) as { app?: string; sets?: unknown[]; settings?: Partial<Settings> };
    if (data.app !== 'locipass' || !Array.isArray(data.sets)) throw new Error('로키패스 백업 파일이 아닙니다.');
    let n = 0;
    for (const raw of data.sets) {
      const s = migrateSet(raw);
      if (!s) continue;
      set((st) => {
        const sets = { ...st.sets };
        delete sets[s.id];
        return { sets };
      });
      await get().saveSet(s);
      n++;
    }
    if (data.settings) get().updateSettings({ ...data.settings, apiKey: get().settings.apiKey });
    return n;
  },

  wipe: async () => {
    await wipeAll();
    set({ index: [], sets: {}, lastSetId: 'demo-osi7', settings: loadSettings() });
  },
}));
