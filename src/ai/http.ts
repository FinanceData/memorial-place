import { AiError, maskSecrets } from './errors';

export const TIMEOUT_MS = 45_000;
const BACKOFF = [1000, 2000];

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      rej(new AiError('aborted', '취소됨'));
    });
  });

/** JSON POST. 401/403·429는 즉시 실패, 5xx·네트워크는 1s·2s 백오프로 재시도, 45초 타임아웃 */
export async function postJson(url: string, body: unknown, headers: Record<string, string>, opts: { signal?: AbortSignal; key?: string } = {}): Promise<unknown> {
  let lastErr: AiError | null = null;
  for (let attempt = 0; attempt <= BACKOFF.length; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort('timeout'), TIMEOUT_MS);
    const onAbort = () => ctrl.abort('user');
    opts.signal?.addEventListener('abort', onAbort);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
      if (res.status === 401 || res.status === 403) throw new AiError('auth', 'API 키가 거부되었습니다.', { status: res.status });
      if (res.status === 429) throw new AiError('rate', '요청 한도 초과', { status: 429, retryAfterSec: Number(res.headers.get('retry-after')) || 30 });
      if (res.status >= 500) {
        lastErr = new AiError('server', `서버 오류 ${res.status}`, { status: res.status });
      } else if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new AiError('server', maskSecrets(`요청 실패 ${res.status}: ${text.slice(0, 200)}`, opts.key), { status: res.status });
      } else {
        return await res.json();
      }
    } catch (e) {
      if (e instanceof AiError && e.kind !== 'server') throw e;
      if (opts.signal?.aborted) throw new AiError('aborted', '취소됨');
      if (ctrl.signal.aborted) throw new AiError('timeout', '45초 타임아웃');
      if (!(e instanceof AiError)) lastErr = new AiError('network', maskSecrets(e instanceof Error ? e.message : String(e), opts.key));
      else lastErr = e;
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
    }
    if (attempt < BACKOFF.length) await sleep(BACKOFF[attempt], opts.signal);
  }
  throw lastErr ?? new AiError('network', '알 수 없는 네트워크 오류');
}
