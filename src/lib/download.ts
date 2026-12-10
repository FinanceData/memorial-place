// 파일 내려받기: 일반 웹은 Blob 링크, Claude 아티팩트(Claude 사이트)에서는 downloads 기능을 쓴다.
// __HOST__는 빌드 때 상수로 바뀌므로, 각 빌드에는 한쪽 구현만 남는다.
type SaveFn = (req: { filename: string; data: string | Blob }) => Promise<unknown>;
interface ClaudeHost {
  use: (name: string) => Promise<unknown>;
}

export type SaveOutcome = 'saved' | 'declined' | 'unavailable';

let dl: Promise<{ save: SaveFn } | null> | null = null;

function artifactDownloads(): Promise<{ save: SaveFn } | null> {
  if (dl) return dl;
  const host = (globalThis as { claude?: ClaudeHost }).claude;
  if (!host?.use) return Promise.resolve(null);
  // use()는 늦게 풀릴 수 있다: 20초 안에 답이 없으면 이번에는 포기하고 다음 클릭 때 다시 묻는다
  let timedOut = false;
  const p = Promise.race([
    host.use('downloads').then((v) => (v && typeof (v as { save?: unknown }).save === 'function' ? (v as { save: SaveFn }) : null)),
    new Promise<null>((r) =>
      setTimeout(() => {
        timedOut = true;
        r(null);
      }, 20000),
    ),
  ]).catch(() => null);
  dl = p.then((v) => {
    if (!v && timedOut) dl = null;
    return v;
  });
  return dl;
}

async function saveViaHost(filename: string, data: string | Blob): Promise<SaveOutcome> {
  const d = await artifactDownloads();
  if (!d) return 'unavailable';
  try {
    await d.save({ filename, data });
    return 'saved';
  } catch (e) {
    const code = (e as { code?: string })?.code ?? '';
    return /declin|cancel|abort/i.test(code) ? 'declined' : 'unavailable';
  }
}

function clickLink(href: string, filename: string) {
  const a = document.createElement('a');
  a.href = href;
  a.setAttribute('download', filename);
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function saveViaLink(filename: string, data: string | Blob, mime: string): Promise<SaveOutcome> {
  try {
    const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
    const url = URL.createObjectURL(blob);
    clickLink(url, filename);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'saved';
  } catch {
    return 'unavailable';
  }
}

async function bundledViaHost(path: string, filename: string): Promise<SaveOutcome> {
  try {
    const res = await fetch(path);
    if (!res.ok) return 'unavailable';
    return saveViaHost(filename, await res.blob());
  } catch {
    return 'unavailable';
  }
}

async function bundledViaLink(path: string, filename: string): Promise<SaveOutcome> {
  clickLink(path, filename);
  return 'saved';
}

/** 앱이 만든 파일(.ics·백업 JSON)을 내려받게 한다 */
export const saveFile: (filename: string, data: string | Blob, mime: string) => Promise<SaveOutcome> =
  __HOST__ === 'artifact' ? (f, d) => saveViaHost(f, d) : saveViaLink;

/** 배포본에 포함된 파일(매뉴얼 PDF·발표자료·영상)을 내려받게 한다 */
export const saveBundledFile: (path: string, filename: string) => Promise<SaveOutcome> = __HOST__ === 'artifact' ? bundledViaHost : bundledViaLink;
