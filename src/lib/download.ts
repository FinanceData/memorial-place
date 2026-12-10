// 파일 내려받기: 일반 웹은 Blob 링크, Claude 아티팩트에서는 downloads 기능을 쓴다.
type SaveFn = (req: { filename: string; data: string | Blob }) => Promise<{ status: string }>;
interface ClaudeHost {
  use: (name: string) => Promise<unknown>;
}

let dl: Promise<{ save: SaveFn } | null> | null = null;

function artifactDownloads(): Promise<{ save: SaveFn } | null> {
  if (dl) return dl;
  const host = (globalThis as { claude?: ClaudeHost }).claude;
  if (__HOST__ !== 'artifact' || !host?.use) return (dl = Promise.resolve(null));
  dl = Promise.race([
    host.use('downloads').then((v) => (v && typeof (v as { save?: unknown }).save === 'function' ? (v as { save: SaveFn }) : null)),
    new Promise<null>((r) => setTimeout(() => r(null), 8000)),
  ]).catch(() => null);
  return dl;
}

export type SaveOutcome = 'saved' | 'declined' | 'unavailable';

export async function saveFile(filename: string, data: string | Blob, mime: string): Promise<SaveOutcome> {
  if (__HOST__ === 'artifact') {
    const d = await artifactDownloads();
    if (!d) return 'unavailable';
    try {
      await d.save({ filename, data });
      return 'saved';
    } catch (e) {
      return (e as { code?: string })?.code === 'declined' ? 'declined' : 'unavailable';
    }
  }
  try {
    const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'saved';
  } catch {
    return 'unavailable';
  }
}

/** 배포본에 포함된 파일(매뉴얼 PDF·발표자료·영상)을 내려받는다 */
export async function saveBundledFile(path: string, filename: string): Promise<SaveOutcome> {
  if (__HOST__ !== 'artifact') {
    const a = document.createElement('a');
    a.href = path;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return 'saved';
  }
  try {
    const res = await fetch(path);
    if (!res.ok) return 'unavailable';
    return saveFile(filename, await res.blob(), res.headers.get('content-type') ?? 'application/octet-stream');
  } catch {
    return 'unavailable';
  }
}
