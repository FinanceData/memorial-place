// AI 응답 스키마 검증 + 느슨한 JSON 추출
export interface RawChunk {
  order: number;
  stationId?: string;
  answer: string;
  keywords: string[];
  hint?: string;
  scene?: string;
  link?: string;
  examPoint?: string;
  needsUnderstanding?: boolean;
}

/** 코드블록·앞뒤 설명을 걷어 내고 JSON 객체를 꺼낸다 */
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error('JSON 객체를 찾지 못했습니다.');
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');

export type ValidateResult = { ok: true; chunks: RawChunk[] } | { ok: false; error: string };

/** mode=analyze: answer·keywords 필수 / mode=scene: scene 필수 */
export function validatePayload(obj: unknown, mode: 'analyze' | 'scene'): ValidateResult {
  if (!obj || typeof obj !== 'object') return { ok: false, error: '최상위가 객체가 아닙니다.' };
  const arr = (obj as { chunks?: unknown }).chunks;
  if (!Array.isArray(arr) || arr.length === 0) return { ok: false, error: 'chunks 배열이 없거나 비었습니다.' };
  const out: RawChunk[] = [];
  for (let i = 0; i < arr.length; i++) {
    const c = arr[i] as Record<string, unknown>;
    if (!c || typeof c !== 'object') return { ok: false, error: `chunks[${i}]가 객체가 아닙니다.` };
    const order = Number(c.order ?? i + 1);
    const answer = str(c.answer);
    const keywords = Array.isArray(c.keywords) ? c.keywords.map(str).filter(Boolean) : [];
    const scene = str(c.scene);
    if (!Number.isFinite(order)) return { ok: false, error: `chunks[${i}].order가 숫자가 아닙니다.` };
    if (mode === 'analyze' && !answer) return { ok: false, error: `chunks[${i}].answer가 비었습니다.` };
    if (mode === 'analyze' && keywords.length === 0) return { ok: false, error: `chunks[${i}].keywords가 비었습니다.` };
    if (mode === 'scene' && !scene) return { ok: false, error: `chunks[${i}].scene이 비었습니다.` };
    out.push({
      order,
      stationId: str(c.stationId) || undefined,
      answer,
      keywords,
      hint: str(c.hint) || undefined,
      scene: scene || undefined,
      link: str(c.link),
      examPoint: str(c.examPoint) || undefined,
      needsUnderstanding: c.needsUnderstanding === true || c.needsUnderstanding === 'true',
    });
  }
  return { ok: true, chunks: out };
}

export function parseAndValidate(text: string, mode: 'analyze' | 'scene'): ValidateResult {
  try {
    return validatePayload(extractJson(text), mode);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'JSON 파싱 실패' };
  }
}
