// 저장 계층: IndexedDB(idb-keyval) 1차 → localStorage → 메모리 폴백. 키 규격은 docs/contract.md 참고.
import { createStore, del, get, keys, set } from 'idb-keyval';
import type { PalaceSet, SetIndexEntry, Settings } from '../types';

export const KEYS = {
  settings: 'lp.settings.v1',
  setIndex: 'lp.setIndex.v1',
  set: (id: string) => `lp.set.${id}.v1`,
  setBak: (id: string) => `lp.set.${id}.bak`,
  templates: 'lp.templates.v1',
  firstRun: 'lp.firstRun.v1',
  draft: 'lp.draft.v1',
  lastSet: 'lp.lastSet.v1',
} as const;

export type StorageMode = 'idb' | 'local' | 'memory';

const memory = new Map<string, string>();
let idbStore: ReturnType<typeof createStore> | null = null;
let mode: StorageMode | null = null;

function lsAvailable(): boolean {
  try {
    const k = '__lp_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

/** 실제로 쓸 수 있는 저장소를 고른다(한 번만 검사) */
export async function detectStorage(): Promise<StorageMode> {
  if (mode) return mode;
  const forced = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('storage') : null;
  if (forced !== 'local' && forced !== 'memory' && typeof indexedDB !== 'undefined') {
    try {
      idbStore = createStore('locipass', 'kv');
      await Promise.race([
        set('__probe__', 1, idbStore).then(() => del('__probe__', idbStore!)),
        new Promise((_, rej) => setTimeout(() => rej(new Error('idb timeout')), 1500)),
      ]);
      mode = 'idb';
      return mode;
    } catch {
      idbStore = null;
    }
  }
  mode = forced !== 'memory' && lsAvailable() ? 'local' : 'memory';
  return mode;
}

export function storageMode(): StorageMode {
  return mode ?? 'memory';
}

// ---- 작은 값(설정·인덱스): localStorage → 메모리
export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = lsAvailable() ? window.localStorage.getItem(key) : memory.get(key) ?? null;
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeLocal(key: string, value: unknown): boolean {
  const raw = JSON.stringify(value);
  try {
    if (lsAvailable()) {
      window.localStorage.setItem(key, raw);
      return true;
    }
  } catch {
    /* 용량 초과 등 → 메모리 */
  }
  memory.set(key, raw);
  return false;
}

export function removeLocal(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* noop */
  }
  memory.delete(key);
}

// ---- 세트 본문: IndexedDB → localStorage → 메모리
export async function readSetRaw(id: string): Promise<unknown | null> {
  const key = KEYS.set(id);
  if (storageMode() === 'idb' && idbStore) {
    try {
      const v = await get(key, idbStore);
      if (v !== undefined) return v;
    } catch {
      /* fallthrough */
    }
  }
  return readLocal<unknown | null>(key, null);
}

/** 반환값: 실제로 저장된 곳 */
export async function writeSetRaw(set: PalaceSet): Promise<StorageMode> {
  const key = KEYS.set(set.id);
  if (storageMode() === 'idb' && idbStore) {
    try {
      await set_(key, set);
      return 'idb';
    } catch {
      /* 폴백 */
    }
  }
  return writeLocal(key, set) ? 'local' : 'memory';
}

async function set_(key: string, value: unknown) {
  await set(key, value, idbStore!);
}

export async function deleteSetRaw(id: string) {
  if (idbStore) {
    try {
      await del(KEYS.set(id), idbStore);
    } catch {
      /* noop */
    }
  }
  removeLocal(KEYS.set(id));
}

export async function wipeAll() {
  if (idbStore) {
    try {
      const all = await keys(idbStore);
      await Promise.all(all.map((k) => del(k, idbStore!)));
    } catch {
      /* noop */
    }
  }
  try {
    Object.keys(window.localStorage)
      .filter((k) => k.startsWith('lp.'))
      .forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* noop */
  }
  memory.clear();
}

// ---- 마이그레이션: version이 다르면 변환, 모르는 형식이면 .bak으로 남기고 새로 만든다
export function migrateSet(raw: unknown): PalaceSet | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<PalaceSet> & { version?: number };
  if (s.version === 1 && s.id && s.palace && Array.isArray(s.chunks)) {
    return { ...s, logs: Array.isArray(s.logs) ? s.logs : [], lang: 'ko' } as PalaceSet;
  }
  return null;
}

export async function backupBroken(id: string, raw: unknown) {
  writeLocal(KEYS.setBak(id), raw);
}

export const DEFAULT_SETTINGS: Settings = {
  provider: (['demo', 'openai', 'gemini', 'compat'].includes(import.meta.env.VITE_DEFAULT_PROVIDER ?? '')
    ? import.meta.env.VITE_DEFAULT_PROVIDER
    : 'demo') as Settings['provider'],
  model: '',
  notify: false,
  reducedMotion: false,
};

export function loadSettings(): Settings {
  const s = readLocal<Partial<Settings>>(KEYS.settings, {});
  return { ...DEFAULT_SETTINGS, ...s };
}

export function saveSettings(s: Settings) {
  writeLocal(KEYS.settings, s);
}

export function loadIndex(): SetIndexEntry[] {
  const v = readLocal<SetIndexEntry[]>(KEYS.setIndex, []);
  return Array.isArray(v) ? v : [];
}

export function saveIndex(index: SetIndexEntry[]) {
  writeLocal(KEYS.setIndex, index);
}
