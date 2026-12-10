import { describe, expect, it } from 'vitest';
import { FALLBACK_SKELETON_WORDS, fallbackAnalyze, fallbackScene, fallbackScenes } from '../../src/ai/fallback';
import { overlappingIndexes } from '../../src/lib/overlap';
import { TEMPLATES } from '../../src/data/templates';
import { SAMPLE_TEXT } from '../../src/components/useDraft';

const stations = TEMPLATES[0].stations;

describe('규칙 기반 장면(키 없음)', () => {
  const chunks = fallbackAnalyze(SAMPLE_TEXT, 40);

  it('예시 자료가 10개 청크로 나뉘고, 여러 청크에 나오는 낱말은 주인공이 되지 않는다', () => {
    expect(chunks).toHaveLength(10);
    expect(chunks.slice(0, 3).map((c) => c.keywords[0])).toEqual(['삽입', '삭제', '갱신']);
  });

  it('한 세트 안에서 장면·소품이 서로 다르고 소재 중복 경고가 없다', () => {
    const scenes = fallbackScenes(chunks, stations, 42);
    expect(new Set(scenes.map((s) => s.scene)).size).toBe(10);
    expect(overlappingIndexes(scenes.map((s) => s.scene), [...stations.map((s) => s.name), ...FALLBACK_SKELETON_WORDS])).toEqual([]);
    for (const s of scenes) {
      const sentences = s.scene.split(/(?<=[.!?])\s+/).filter(Boolean);
      expect(sentences.length).toBeGreaterThanOrEqual(2);
      expect(sentences.length).toBeLessThanOrEqual(3);
    }
  });

  it('seed가 다르면 같은 청크라도 다른 장면이 나온다', () => {
    const a = fallbackScene(chunks[0], stations[0], 1, stations[1]).scene;
    const b = fallbackScene(chunks[0], stations[0], 2, stations[1]).scene;
    expect(a).not.toBe(b);
  });
});
