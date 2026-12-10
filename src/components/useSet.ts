import { useEffect, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import type { PalaceSet } from '../types';

export type SetStatus = 'loading' | 'ready' | 'missing';

/** 세트 1개 로드(+ 마지막으로 본 세트로 기억) */
export function useSet(id: string | undefined): { set: PalaceSet | null; status: SetStatus } {
  const ready = useAppStore((s) => s.ready);
  const cached = useAppStore((s) => (id ? s.sets[id] : undefined));
  const loadSet = useAppStore((s) => s.loadSet);
  const setLast = useAppStore((s) => s.setLast);
  const [status, setStatus] = useState<SetStatus>(cached ? 'ready' : 'loading');
  useEffect(() => {
    if (!id || !ready) return;
    let alive = true;
    loadSet(id).then((s) => {
      if (!alive) return;
      setStatus(s ? 'ready' : 'missing');
      if (s) setLast(id);
    });
    return () => {
      alive = false;
    };
  }, [id, ready, loadSet, setLast]);
  return { set: cached ?? null, status: cached ? 'ready' : status };
}

export function stationOf(set: PalaceSet, stationId: string) {
  return set.palace.stations.find((s) => s.id === stationId);
}

export function sortedChunks(set: PalaceSet) {
  return [...set.chunks].sort((a, b) => a.order - b.order);
}
