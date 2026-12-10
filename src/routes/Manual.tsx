import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import manualMd from '../../docs/manual.md?raw';
import { Markdown, parseMarkdown } from '../components/Markdown';
import { saveBundledFile, saveNotice } from '../lib/download';
import { useDownloadsAvailable } from '../lib/useDownloads';
import { useAppStore } from '../store/useAppStore';

const BASE = import.meta.env.BASE_URL;
export const manualAsset = (name: string) => `${BASE}manual/${name}`;

const ALL_FILES = [
  { key: 'pdf', file: 'manual.pdf', label: '사용설명서 PDF', icon: '📄', save: 'locipass-manual.pdf', web: false },
  { key: 'deck', file: 'deck.pdf', label: '발표자료 PDF', icon: '📑', save: 'locipass-deck.pdf', web: false },
  { key: 'pptx', file: 'deck.pptx', label: '발표자료 PPTX', icon: '📊', save: 'locipass-deck.pptx', web: true },
  { key: 'mp4', file: 'demo.mp4', label: '시연 영상 MP4', icon: '🎬', save: 'locipass-demo.mp4', web: false },
] as const;

/** Claude 아티팩트 배포본에는 PPTX를 싣지 않는다(같은 내용의 발표자료 PDF로 대신한다). */
const FILES = ALL_FILES.filter((f) => __HOST__ !== 'artifact' || !f.web);
/** 자막 파일(.vtt)도 Claude 아티팩트에서는 내보내지 않는다(415). 자막은 영상 화면에 이미 들어 있다. */
const HAS_VTT = __HOST__ !== 'artifact';
/** 오프라인 판을 파일로 연 경우(file://): fetch로 파일을 확인할 수 없으니(콘솔 에러) 확인하지 않는다 */
const LOCAL_FILE = __HOST__ === 'file' && location.protocol === 'file:';
/** HTML 한 파일 판(scripts/package-offline.py가 표시를 넣는다): 영상·내려받을 파일이 옆에 없고, 그림은 본문에 들어 있다 */
const SINGLE = __HOST__ === 'file' && document.querySelector('meta[name="locipass-bundle"][content="single"]') !== null;
const ASSETS = [...FILES.map((x) => x.file), ...(HAS_VTT ? ['demo.vtt'] : []), 'poster.jpg'];
/** 영상 파일을 열지 못했을 때(ZIP 안에서 바로 열었거나 파일이 빠졌을 때) 영상 자리에 보일 안내 */
const VIDEO_LOST =
  __HOST__ === 'file'
    ? '시연 영상 파일을 찾지 못했어요. ZIP으로 받았다면 압축을 모두 푼 뒤 index.html을 다시 열어 주세요.'
    : '시연 영상을 불러오지 못했어요. 잠시 뒤 페이지를 새로 고쳐 주세요.';

type Avail = Record<string, boolean | undefined>;

/** 배포본에 파일이 있는지 HEAD로 확인한다. 파일로 연 오프라인 판은 폴더 판이면 있다고, 한 파일 판이면 없다고 본다 */
function useAvailability(): Avail {
  const [avail, setAvail] = useState<Avail>(() => (LOCAL_FILE || SINGLE ? Object.fromEntries(ASSETS.map((f) => [f, !SINGLE])) : {}));
  useEffect(() => {
    if (LOCAL_FILE || SINGLE) return;
    let live = true;
    for (const f of ASSETS) {
      fetch(manualAsset(f), { method: 'HEAD' })
        .then((r) => live && setAvail((a) => ({ ...a, [f]: r.ok && !(r.headers.get('content-type') ?? '').includes('text/html') })))
        .catch(() => live && setAvail((a) => ({ ...a, [f]: false })));
    }
    return () => {
      live = false;
    };
  }, []);
  return avail;
}

export default function Manual() {
  const blocks = useMemo(() => parseMarkdown(manualMd), []);
  const toc = blocks.filter((b): b is Extract<typeof b, { t: 'h' }> => b.t === 'h' && b.level === 2);
  const avail = useAvailability();
  const canSave = useDownloadsAvailable();
  const showBanner = useAppStore((s) => s.showBanner);
  const resolve = (src: string) => (/^(https?:|data:|\/)/.test(src) ? src : manualAsset(src.replace(/^\.?\/?/, '')));
  const [videoLost, setVideoLost] = useState(false);
  const videoReady = avail['demo.mp4'] !== false && !videoLost;

  const download = async (f: (typeof FILES)[number]) => {
    const r = await saveBundledFile(manualAsset(f.file), f.save);
    const notice = saveNotice(r, f.label);
    if (notice) showBanner(notice);
  };

  return (
    <div className="mx-auto max-w-[860px]">
      <p className="m-0 mb-1 text-[14px] font-semibold text-pen">로키패스 · 5분 사용법</p>
      <h1 className="m-0 mb-4 text-[30px] font-extrabold leading-tight">사용설명서</h1>

      <section className="panel mb-6 overflow-hidden" aria-label="시연 영상과 내려받기">
        {SINGLE ? (
          <p className="m-0 p-4 text-[14px] text-sub" data-testid="single-note">
            이 화면은 HTML 파일 하나로 연 판이라 시연 영상과 내려받을 파일(사용설명서 PDF·발표자료)이 들어 있지 않아요. 영상과 파일은 함께 제출한 자료에서 볼 수 있고, 아래 본문과 그림은 여기서 그대로 읽을 수 있어요.
          </p>
        ) : (
          <>
            {videoReady ? (
              <video
                className="block aspect-video w-full bg-black"
                controls
                preload="metadata"
                playsInline
                poster={avail['poster.jpg'] ? manualAsset('poster.jpg') : undefined}
                data-testid="manual-video"
              >
                <source src={manualAsset('demo.mp4')} type="video/mp4" onError={() => setVideoLost(true)} />
                {HAS_VTT && avail['demo.vtt'] !== false && <track kind="subtitles" src={manualAsset('demo.vtt')} srcLang="ko" label="한국어(영상에 자막이 이미 들어 있음)" />}
              </video>
            ) : (
              <div className="grid aspect-video place-items-center bg-ink/5 p-6 text-center text-sub" data-testid="manual-video">
                {videoLost ? VIDEO_LOST : '시연 영상을 준비하고 있어요.'}
              </div>
            )}
            {canSave === false ? (
              <p className="m-0 p-4 text-[14px] text-sub" data-testid="dl-off">
                이 화면에서는 파일을 내려받을 수 없어요. 영상과 아래 본문은 여기서 그대로 볼 수 있고, 파일은 서비스 주소를 브라우저에서 직접 열면 내려받을 수 있어요.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 p-4">
                {FILES.map((f) => {
                  const off = avail[f.file] === false;
                  return (
                    <button key={f.key} type="button" className="btn flex-1 whitespace-nowrap" disabled={off} onClick={() => void download(f)} data-testid={`dl-${f.key}`} aria-label={`${f.label} 내려받기`}>
                      {f.icon} {f.label}
                      {off ? ' (준비 중)' : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      <nav className="panel mb-8 p-4" aria-label="목차">
        <p className="m-0 mb-2 font-bold">목차</p>
        <ol className="m-0 grid gap-1 pl-5 sm:grid-cols-2" data-testid="manual-toc">
          {toc.map((h) => (
            <li key={h.id}>
              <button type="button" className="text-left text-pen underline-offset-2 hover:underline" onClick={() => document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                {h.text.replace(/^\d+\.\s*/, '')}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <article data-testid="manual-body">
        <Markdown blocks={blocks.filter((b) => !(b.t === 'h' && b.level === 1))} resolve={resolve} />
      </article>

      <div className="mt-10 flex flex-wrap gap-2">
        <Link to="/" className="btn btn-primary no-underline">
          데모로 바로 해 보기 →
        </Link>
      </div>
    </div>
  );
}
