import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import type { Settings as S } from '../types';
import { ConfirmModal, PageTitle } from '../components/ui';
import { testConnection } from '../ai/provider';
import { AiError, maskKey, userMessage } from '../ai/errors';
import { claudeSample } from '../ai/claude';
import { saveFile, saveNotice } from '../lib/download';
import { useDownloadsAvailable } from '../lib/useDownloads';
import { NOTIFY_LIMIT_TEXT, notifyPermission, requestNotify } from '../lib/notify';
import { kstStamp } from '../lib/ics';

const DEFAULT_MODEL: Record<S['provider'], string> = { demo: '', openai: 'gpt-4o-mini', gemini: 'gemini-2.5-flash', compat: 'llama3.1', claude: '' };

export default function Settings() {
  const settings = useAppStore((s) => s.settings);
  const update = useAppStore((s) => s.updateSettings);
  const exportData = useAppStore((s) => s.exportData);
  const importData = useAppStore((s) => s.importData);
  const wipe = useAppStore((s) => s.wipe);
  const storage = useAppStore((s) => s.storage);
  const showBanner = useAppStore((s) => s.showBanner);
  const canSave = useDownloadsAvailable();
  const navigate = useNavigate();
  const [keyInput, setKeyInput] = useState('');
  const [test, setTest] = useState<{ state: 'idle' | 'running' | 'ok' | 'fail'; text?: string; kind?: string }>({ state: 'idle' });
  const [claudeOk, setClaudeOk] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    claudeSample().then((s) => alive && setClaudeOk(!!s));
    return () => {
      alive = false;
    };
  }, []);

  const providers: { id: S['provider']; title: string; desc: string; show: boolean }[] = [
    { id: 'demo', title: '데모 · 규칙 기반', desc: '키 없이 바로 동작. 자료를 규칙으로 나누고 장면 템플릿으로 만듭니다.', show: true },
    { id: 'claude', title: 'Claude (이 페이지에 내장)', desc: 'Claude 사이트에서 열었을 때만 보입니다. 키 없이 Claude가 장면을 씁니다.', show: __HOST__ === 'artifact' && claudeOk },
    { id: 'openai', title: 'OpenAI', desc: '내 OpenAI API 키 · 기본 모델 gpt-4o-mini', show: true },
    { id: 'gemini', title: 'Google Gemini', desc: '내 Gemini API 키 · 기본 모델 gemini-2.5-flash', show: true },
    { id: 'compat', title: 'OpenAI 호환(로컬 LLM)', desc: 'Ollama·LM Studio 등. 예: http://localhost:11434/v1', show: true },
  ];

  const choose = (p: S['provider']) => {
    update({ provider: p, model: DEFAULT_MODEL[p] });
    setTest({ state: 'idle' });
  };

  const saveKey = () => {
    if (!keyInput.trim()) return;
    update({ apiKey: keyInput.trim() });
    setKeyInput('');
    showBanner({ kind: 'success', text: '키를 이 브라우저에만 저장했어요.' });
  };

  const runTest = async () => {
    setTest({ state: 'running' });
    try {
      await testConnection(useAppStore.getState().settings);
      setTest({ state: 'ok', text: '연결 성공! 이제 내 자료로 만들 때 AI가 장면을 씁니다.' });
    } catch (e) {
      const err = e instanceof AiError ? e : new AiError('network', String(e));
      setTest({ state: 'fail', text: userMessage(err), kind: err.kind });
    }
  };

  const live = settings.provider !== 'demo';
  const needsKey = settings.provider === 'openai' || settings.provider === 'gemini';
  const perm = notifyPermission();

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="설정" kicker="AI 제공자 · 알림 · 데이터" />

      <section className="panel flex flex-col gap-4 p-5" aria-labelledby="ai-title">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="ai-title" className="m-0 text-[20px] font-extrabold">
            AI 제공자
          </h2>
          {live && <span className="chip border-pen/40 text-pen">베타</span>}
        </div>
        <p className="m-0 rounded-xl border border-ok/40 bg-ok/10 px-3 py-2 text-[14px]" data-testid="privacy-note">
          🔒 키는 이 브라우저에만 저장되고 어디로도 전송되지 않습니다(호출 대상 제공자 제외). 서버·계정이 없습니다.
        </p>
        {__HOST__ === 'artifact' && (
          <p className="m-0 rounded-xl bg-hl/25 px-3 py-2 text-[14px]">이 배포본(Claude 사이트)에서는 브라우저 보안 정책 때문에 외부 AI 서버(OpenAI·Gemini) 호출이 막힐 수 있어요. 그럴 땐 Claude 연결이나 데모 모드를 쓰세요.</p>
        )}
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="AI 제공자">
          {providers
            .filter((p) => p.show)
            .map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={settings.provider === p.id}
                onClick={() => choose(p.id)}
                className={`flex min-h-[72px] flex-col items-start gap-0.5 rounded-xl border p-3 text-left ${settings.provider === p.id ? 'border-pen bg-pen/10' : 'border-line bg-card hover:border-ink/40'}`}
                data-testid={`provider-${p.id}`}
              >
                <span className="text-[15px] font-bold">{p.title}</span>
                <span className="text-[13px] text-sub">{p.desc}</span>
              </button>
            ))}
        </div>

        {live && settings.provider !== 'claude' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="model">
                모델
              </label>
              <input id="model" className="field" value={settings.model} placeholder={DEFAULT_MODEL[settings.provider]} onChange={(e) => update({ model: e.target.value })} />
            </div>
            {settings.provider === 'compat' && (
              <div>
                <label className="label" htmlFor="base-url">
                  서버 주소(baseUrl)
                </label>
                <input id="base-url" className="field" value={settings.baseUrl ?? ''} placeholder="http://localhost:11434/v1" onChange={(e) => update({ baseUrl: e.target.value })} />
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="label" htmlFor="api-key">
                API 키 {settings.provider === 'compat' && <span className="font-normal text-sub">(선택)</span>}
              </label>
              <div className="flex gap-2">
                <input
                  id="api-key"
                  type="password"
                  className="field flex-1"
                  value={keyInput}
                  placeholder={settings.apiKey ? `저장됨: ${maskKey(settings.apiKey)}` : settings.provider === 'gemini' ? 'AIza…' : 'sk-…'}
                  onChange={(e) => setKeyInput(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  data-testid="api-key"
                />
                <button className="btn shrink-0" onClick={saveKey} disabled={!keyInput.trim()} data-testid="save-key">
                  저장
                </button>
              </div>
              {settings.apiKey && (
                <div className="mt-2 flex items-center gap-2 text-[13px] text-sub">
                  <span>저장된 키 {maskKey(settings.apiKey)}</span>
                  <button className="btn btn-ghost min-h-[32px] px-2 text-[13px] text-hot" onClick={() => update({ apiKey: undefined })}>
                    키 지우기
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {live && (
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-primary" onClick={runTest} disabled={test.state === 'running' || (needsKey && !settings.apiKey)} data-testid="test-connection">
              {test.state === 'running' ? '확인 중…' : '연결 테스트'}
            </button>
            {needsKey && !settings.apiKey && <span className="text-[14px] text-sub">키가 없으면 데모 모드로 동작합니다.</span>}
            <button className="btn" onClick={() => choose('demo')} data-testid="continue-demo">
              데모로 계속
            </button>
          </div>
        )}
        {test.state === 'ok' && (
          <p className="m-0 text-[15px] font-semibold text-ok" role="status">
            {test.text}
          </p>
        )}
        {test.state === 'fail' && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-hot/40 bg-hot/10 px-3 py-2" role="alert" data-testid="test-error">
            <span className="flex-1 text-[15px]">{test.text}</span>
            <button
              className="btn btn-primary"
              onClick={() => {
                choose('demo');
                navigate('/');
              }}
            >
              데모로 계속
            </button>
          </div>
        )}
      </section>

      <section className="panel flex flex-col gap-3 p-5" aria-labelledby="pref-title">
        <h2 id="pref-title" className="m-0 text-[20px] font-extrabold">
          알림 · 화면
        </h2>
        <p className="m-0 text-[14px] text-sub">{NOTIFY_LIMIT_TEXT}</p>
        <label className="flex min-h-[44px] items-center gap-3">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[rgb(var(--pen))]"
            checked={settings.notify && perm === 'granted'}
            onChange={async (e) => {
              if (e.target.checked) {
                const p = await requestNotify();
                update({ notify: p === 'granted' });
                if (p !== 'granted') showBanner({ kind: 'warn', text: p === 'unsupported' ? '이 화면에서는 알림을 쓸 수 없어요.' : '알림 권한이 거부되었어요.' });
              } else update({ notify: false });
            }}
          />
          <span>복습 알림 켜기 {perm === 'denied' && <span className="text-[13px] text-hot">(브라우저에서 차단됨)</span>}</span>
        </label>
        <label className="flex min-h-[44px] items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--pen))]" checked={settings.reducedMotion} onChange={(e) => update({ reducedMotion: e.target.checked })} />
          <span>움직임 줄이기(카드 펼침·뒤집기 애니메이션 끄기)</span>
        </label>
      </section>

      <section className="panel flex flex-col gap-3 p-5" aria-labelledby="data-title">
        <h2 id="data-title" className="m-0 text-[20px] font-extrabold">
          데이터
        </h2>
        <p className="m-0 text-[14px] text-sub">
          모든 기록은 이 브라우저 안에만 있습니다(저장소: {storage === 'idb' ? 'IndexedDB' : storage === 'local' ? 'localStorage' : '메모리 — 새로고침하면 사라짐'}). 다른 기기로 옮기려면 내보내기/가져오기를 쓰세요. 내보낸 파일에 API 키는 들어가지 않습니다.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            disabled={canSave === false}
            title={canSave === false ? '이 화면에서는 파일을 내려받을 수 없어요' : undefined}
            onClick={async () => {
              const json = await exportData();
              const r = await saveFile(`locipass-backup-${kstStamp(new Date()).slice(0, 8)}.json`, json, 'application/json');
              const notice = saveNotice(r, '백업 파일');
              if (notice) showBanner(notice);
            }}
          >
            데이터 내보내기(JSON)
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            가져오기
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const n = await importData(await f.text());
                showBanner({ kind: 'success', text: `세트 ${n}개를 가져왔어요.` });
              } catch (err) {
                showBanner({ kind: 'error', text: `가져오지 못했어요: ${(err as Error).message}` });
              }
            }}
          />
          <button className="btn btn-ghost text-hot" onClick={() => setConfirmWipe(true)} data-testid="wipe">
            전체 삭제
          </button>
        </div>
      </section>

      <p className="m-0 text-[13px] text-sub">
        로키패스 v1 · 빌드 {__BUILD_TIME__.slice(0, 10)} · 서버 없음 · 외부 분석 스크립트 없음
      </p>

      <ConfirmModal
        open={confirmWipe}
        title="모든 데이터를 지울까요?"
        body="내 세트, 연습 기록, 일정, 설정(키 포함)이 이 브라우저에서 모두 지워지며 되돌릴 수 없습니다."
        phrase="전체 삭제"
        confirmLabel="모두 지우기"
        onClose={() => setConfirmWipe(false)}
        onConfirm={async () => {
          await wipe();
          setConfirmWipe(false);
          showBanner({ kind: 'info', text: '모든 데이터를 지웠어요.' });
          navigate('/');
        }}
      />
    </div>
  );
}
