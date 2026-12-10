// Claude 아티팩트(Claude 사이트)로 배포됐을 때만 쓰는 경로: 페이지가 Claude에게 직접 묻는다(키 불필요).
import { AiError } from './errors';

type SampleFn = ((input: string, opts?: { signal?: AbortSignal; modelTier?: 'quick' | 'default' | 'complex' }) => Promise<{ text: string; truncated?: boolean }>) & {
  json?: unknown;
};

interface ClaudeHost {
  use: (name: string) => Promise<unknown>;
}

let samplePromise: Promise<SampleFn | null> | null = null;

export function claudeSample(): Promise<SampleFn | null> {
  if (samplePromise) return samplePromise;
  const host = (globalThis as { claude?: ClaudeHost }).claude;
  if (__HOST__ !== 'artifact' || !host || typeof host.use !== 'function') {
    samplePromise = Promise.resolve(null);
    return samplePromise;
  }
  // use()는 늦게(수십 초) 풀릴 수 있다: 20초 안에 답이 없으면 이번에는 숨기고, 다음에 다시 묻는다
  let timedOut = false;
  const p = Promise.race([
    host.use('sample').then((v) => (typeof v === 'function' ? (v as SampleFn) : null)),
    new Promise<null>((res) =>
      setTimeout(() => {
        timedOut = true;
        res(null);
      }, 20000),
    ),
  ]).catch(() => null);
  samplePromise = p.then((v) => {
    if (!v && timedOut) samplePromise = null;
    return v;
  });
  return samplePromise;
}

export async function claudeComplete(system: string, user: string, signal?: AbortSignal): Promise<string> {
  const sample = await claudeSample();
  if (!sample) throw new AiError('unavailable', '이 화면에서는 Claude 연결을 쓸 수 없습니다. 데모 모드로 계속합니다.');
  try {
    const r = await sample(`${system}\n\n${user}`, { signal, modelTier: 'default' });
    return r.text;
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'rate_limited') throw new AiError('rate', '요청 한도 초과', { retryAfterSec: 30 });
    if (code === 'not_granted') throw new AiError('unavailable', 'Claude 사용 동의가 없어 데모 모드로 계속합니다.');
    throw new AiError('network', (e as Error)?.message ?? 'Claude 호출 실패');
  }
}
