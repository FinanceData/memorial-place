// 파일 내려받기: 일반 웹은 Blob 링크, Claude 아티팩트(Claude 사이트)에서는 downloads 기능을 쓴다.
// __HOST__는 빌드 때 상수로 바뀌므로, 각 빌드에는 한쪽 구현만 남는다.
type SaveFn = (req: { filename: string; data: string | Blob }) => Promise<unknown>;
interface ClaudeHost {
  use: (name: string) => Promise<unknown>;
}

/** saved 저장됨 · declined 사용자가 취소 · busy 저장 확인 창이 이미 열림(잠시 뒤 다시) · host 이 앱은 파일 저장 불가 · unavailable 그 밖의 실패 */
export type SaveOutcome = 'saved' | 'declined' | 'busy' | 'host' | 'unavailable';

let dl: Promise<{ save: SaveFn } | null> | null = null;
/** Claude 사이트의 내려받기 기능: true 쓸 수 있음 · false 이 화면에서는 못 씀 · null 아직 모름(답이 늦음) */
let known: boolean | null = null;

function artifactDownloads(): Promise<{ save: SaveFn } | null> {
  if (dl) return dl;
  const host = (globalThis as { claude?: ClaudeHost }).claude;
  // Claude가 아직 붙지 않았을 수 있다: '못 씀'으로 단정하지 않고(버튼 유지) 다음 호출 때 다시 본다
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
    else known = !!v;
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
    if (/declin|cancel|abort/i.test(code)) return 'declined';
    if (code === 'rate_limited') return 'busy';
    if (code === 'host_unavailable') return 'host';
    return 'unavailable';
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

/** 이 화면에서 내려받기를 쓸 수 있는지: true · false(버튼을 감춘다) · null(아직 모름 — 버튼은 두고 누를 때 다시 묻는다). 일반 웹은 항상 true */
export const downloadsAvailable: () => Promise<boolean | null> =
  __HOST__ === 'artifact' ? () => artifactDownloads().then((v) => (v ? true : known === false ? false : null)) : () => Promise.resolve(true);

/** 저장이 안 됐을 때 보여 줄 안내(저장 성공 안내는 각 화면이 따로 띄운다) */
export function saveNotice(r: SaveOutcome, what: string): { kind: 'info' | 'warn' | 'error'; text: string } | null {
  switch (r) {
    case 'declined':
      return { kind: 'info', text: '내려받기를 취소했어요.' };
    case 'busy':
      return { kind: 'info', text: '저장 확인 창이 이미 열려 있어요. 잠시 뒤 다시 눌러 주세요.' };
    case 'host':
      return { kind: 'warn', text: `이 앱에서는 ${what}을(를) 저장할 수 없어요. 브라우저나 컴퓨터에서 열어 내려받아 주세요.` };
    case 'unavailable':
      return { kind: 'error', text: `이 화면에서는 ${what}을(를) 내려받지 못했어요. 잠시 뒤 다시 누르거나 브라우저에서 직접 열어 주세요.` };
    default:
      return null;
  }
}
