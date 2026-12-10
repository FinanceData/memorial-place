import { useCallback, useRef, useState } from 'react';
import type { Chunk, Station } from '../types';
import { KEYS, readLocal, writeLocal } from '../store/persistence';
import type { TemplateId } from '../data/templates';

export interface Draft {
  title: string;
  exam: string;
  topic: string;
  examDate: string;
  text: string;
  chunks: Chunk[];
  templateId: TemplateId | 'custom';
  stations: Station[];
  analyzedWith?: string;
}

export const EMPTY_DRAFT: Draft = { title: '', exam: '', topic: '', examDate: '', text: '', chunks: [], templateId: 'home-10', stations: [] };

export function useDraft(): [Draft, (patch: Partial<Draft>) => void, () => void] {
  const [draft, setDraft] = useState<Draft>(() => ({ ...EMPTY_DRAFT, ...readLocal<Partial<Draft>>(KEYS.draft, {}) }));
  // 최신 값을 ref에 두고 즉시 저장한다(저장 직후 화면을 옮겨도 다음 화면이 같은 초안을 읽게)
  const latest = useRef(draft);
  const update = useCallback((patch: Partial<Draft>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    writeLocal(KEYS.draft, next);
    setDraft(next);
  }, []);
  const reset = useCallback(() => {
    latest.current = EMPTY_DRAFT;
    writeLocal(KEYS.draft, EMPTY_DRAFT);
    setDraft(EMPTY_DRAFT);
  }, []);
  return [draft, update, reset];
}

export const SAMPLE_TEXT = `데이터베이스 정규화 핵심 10
1. 삽입 이상: 불필요한 데이터까지 함께 넣어야 하는 문제
2. 삭제 이상: 하나를 지우면 필요한 정보까지 사라지는 문제
3. 갱신 이상: 일부만 고쳐져 데이터가 서로 어긋나는 문제
4. 제1정규형(1NF): 모든 속성 값이 원자값
5. 제2정규형(2NF): 부분 함수 종속 제거
6. 제3정규형(3NF): 이행 함수 종속 제거
7. BCNF: 모든 결정자가 후보키
8. 제4정규형(4NF): 다치 종속 제거
9. 제5정규형(5NF): 조인 종속 제거
10. 반정규화: 성능을 위해 의도적으로 중복을 허용`;
