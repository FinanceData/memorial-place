import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { PageTitle } from '../components/ui';
import { SAMPLE_TEXT, useDraft } from '../components/useDraft';
import { MAX_INPUT } from '../lib/chunking';
import { analyzeChunks, isLive } from '../ai/provider';
import { AiError, userMessage } from '../ai/errors';
import { kstYmd } from '../lib/time';

const PROVIDER_NAME: Record<string, string> = { demo: '규칙 기반(키 없음)', openai: 'OpenAI', gemini: 'Gemini', compat: '로컬 LLM', claude: 'Claude' };

export function Steps({ at }: { at: 1 | 2 | 3 | 4 }) {
  const names = ['자료', '청크', '지점', '장면'];
  return (
    <ol className="m-0 mb-5 flex list-none flex-wrap gap-2 p-0 text-[14px] font-semibold" aria-label="만들기 단계">
      {names.map((n, i) => (
        <li key={n} className={`flex items-center gap-2 rounded-full px-3 py-1 ${i + 1 === at ? 'bg-ink text-paper' : i + 1 < at ? 'bg-ok/15 text-ok' : 'bg-ink/5 text-sub'}`} aria-current={i + 1 === at ? 'step' : undefined}>
          <span>{i + 1}</span>
          {n}
        </li>
      ))}
    </ol>
  );
}

export default function NewSource() {
  const [draft, update] = useDraft();
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const navigate = useNavigate();
  const [state, setState] = useState<{ running: boolean; error?: string; kind?: string; countdown?: number }>({ running: false });
  const fileRef = useRef<HTMLInputElement>(null);
  const ctrl = useRef<AbortController | null>(null);
  const len = draft.text.length;

  useEffect(() => () => ctrl.current?.abort(), []);
  useEffect(() => {
    if (!state.countdown) return;
    const t = setTimeout(() => setState((s) => ({ ...s, countdown: (s.countdown ?? 1) - 1 })), 1000);
    return () => clearTimeout(t);
  }, [state.countdown]);

  const analyze = async (forceDemo = false) => {
    if (!draft.text.trim()) return;
    const s = forceDemo ? { ...settings, provider: 'demo' as const } : settings;
    ctrl.current?.abort();
    ctrl.current = new AbortController();
    setState({ running: true });
    try {
      const chunks = await analyzeChunks({ text: draft.text, exam: draft.exam, maxChunks: isLive(s) ? 20 : 40, language: 'ko' }, s, { signal: ctrl.current.signal, onNote: (t) => useAppStore.getState().showBanner({ kind: 'info', text: t }) });
      if (!chunks.length) {
        setState({ running: false, error: '나눌 항목을 찾지 못했어요. 줄바꿈이나 번호(1. 2. 3.)로 항목을 구분해 주세요.' });
        return;
      }
      update({ chunks, analyzedWith: PROVIDER_NAME[s.provider], title: draft.title || draft.topic || draft.exam || chunks[0].answer.slice(0, 20) });
      setState({ running: false });
      navigate('/new/chunks');
    } catch (e) {
      const err = e instanceof AiError ? e : new AiError('network', String(e));
      setState({ running: false, error: userMessage(err), kind: err.kind, countdown: err.kind === 'rate' ? 30 : undefined });
    }
  };

  const onFile = async (f: File) => {
    if (!/\.(txt|md|markdown)$/i.test(f.name)) {
      setState({ running: false, error: '.txt 또는 .md 파일만 넣을 수 있어요.' });
      return;
    }
    const text = await f.text();
    update({ text: text.slice(0, MAX_INPUT) });
    if (text.length > MAX_INPUT) setState({ running: false, error: `파일이 ${text.length.toLocaleString()}자라 앞 ${MAX_INPUT.toLocaleString()}자만 넣었어요. 나머지는 다음 세트로 만드세요.` });
  };

  return (
    <div>
      <Steps at={1} />
      <PageTitle title="내 자료로 만들기" kicker="1단계 · 요약 붙여넣기">
        자격증 요약·목록·기출 정리를 붙여넣으세요. 번호·불릿·줄바꿈을 기준으로 10~20개의 암기 청크로 나눕니다.
      </PageTitle>
      <form
        className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
        onSubmit={(e) => {
          e.preventDefault();
          void analyze();
        }}
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-end justify-between gap-2">
            <label className="label m-0" htmlFor="source">
              자료
            </label>
            <span className={`text-[13px] tabular-nums ${len > MAX_INPUT * 0.95 ? 'text-hot' : 'text-sub'}`} data-testid="char-count">
              {len.toLocaleString()} / {MAX_INPUT.toLocaleString()}자
            </span>
          </div>
          <textarea
            id="source"
            className="field min-h-[320px] font-[inherit] leading-relaxed"
            value={draft.text}
            maxLength={MAX_INPUT}
            onChange={(e) => update({ text: e.target.value })}
            placeholder={'예)\n1. 물리 계층: 비트 전송, 허브·리피터\n2. 데이터링크 계층: 프레임, MAC 주소\n…'}
            data-testid="source-text"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              📄 .txt/.md 파일 넣기
            </button>
            <input ref={fileRef} type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" className="hidden" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
            <button type="button" className="btn" onClick={() => update({ text: SAMPLE_TEXT, exam: draft.exam || '정보처리기사 필기', topic: draft.topic || '데이터베이스 정규화', title: draft.title || '데이터베이스 정규화 핵심 10' })} data-testid="sample">
              예시 자료 넣기
            </button>
            {draft.text && (
              <button type="button" className="btn btn-ghost" onClick={() => update({ text: '' })}>
                비우기
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <div>
            <label className="label" htmlFor="title">
              세트 이름
            </label>
            <input id="title" className="field" value={draft.title} maxLength={40} onChange={(e) => update({ title: e.target.value })} placeholder="예: 정규화 핵심 10" />
          </div>
          <div>
            <label className="label" htmlFor="exam">
              시험명
            </label>
            <input id="exam" className="field" value={draft.exam} maxLength={40} onChange={(e) => update({ exam: e.target.value })} placeholder="예: 정보처리기사 필기" />
          </div>
          <div>
            <label className="label" htmlFor="topic">
              주제
            </label>
            <input id="topic" className="field" value={draft.topic} maxLength={40} onChange={(e) => update({ topic: e.target.value })} placeholder="예: 데이터베이스" />
          </div>
          <div>
            <label className="label" htmlFor="new-exam-date">
              시험일 <span className="font-normal text-sub">(선택)</span>
            </label>
            <input id="new-exam-date" type="date" className="field" min={kstYmd(new Date())} value={draft.examDate} onChange={(e) => update({ examDate: e.target.value })} />
          </div>
          <div className="rounded-xl bg-ink/5 p-3 text-[14px]">
            분해 방식: <b>{PROVIDER_NAME[settings.provider]}</b>
            {settings.provider === 'demo' ? (
              <>
                {' '}
                · AI로 나누고 장면을 쓰려면 <Link to="/settings">설정에서 키를 넣으세요</Link>.
              </>
            ) : (
              <span className="chip ml-2 border-pen/40 text-pen">베타</span>
            )}
          </div>
          {state.error && (
            <div className="flex flex-col gap-2 rounded-xl border border-hot/40 bg-hot/10 p-3" role="alert">
              <p className="m-0 text-[15px]">{state.error}</p>
              {state.kind && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      updateSettings({ provider: 'demo' });
                      void analyze(true);
                    }}
                  >
                    데모로 계속
                  </button>
                  <button type="button" className="btn" disabled={!!state.countdown} onClick={() => void analyze()}>
                    {state.countdown ? `${state.countdown}초 뒤 다시 시도` : '다시 시도'}
                  </button>
                  {state.kind === 'auth' && (
                    <Link to="/settings" className="btn no-underline">
                      설정에서 키 확인
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
          <button type="submit" className="btn btn-primary btn-lg" disabled={!draft.text.trim() || state.running} data-testid="analyze">
            {state.running ? '나누는 중…' : '분해하기 →'}
          </button>
          {state.running && (
            <button type="button" className="btn btn-ghost" onClick={() => ctrl.current?.abort()}>
              취소
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
