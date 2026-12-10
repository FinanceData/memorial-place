import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { sortedChunks, stationOf, useSet } from '../components/useSet';
import { SetHeader } from '../components/SetHeader';
import { SceneCard } from '../components/SceneCard';
import { ConfirmModal, ErrorState, Loading, ProgressBar, Why } from '../components/ui';
import { generateScenes, isLive, regenerateOne } from '../ai/provider';
import { AiError, userMessage } from '../ai/errors';
import { FALLBACK_SKELETON_WORDS, fallbackScene } from '../ai/fallback';
import { overlappingIndexes } from '../lib/overlap';
import type { Chunk, PalaceSet } from '../types';

interface GenState {
  running: boolean;
  done: number;
  total: number;
  error?: string;
  kind?: AiError['kind'];
  countdown?: number;
}

function providerLabel(p: string) {
  return { demo: '규칙 기반(키 없음)', openai: 'OpenAI', gemini: 'Gemini', compat: '로컬 LLM', claude: 'Claude' }[p] ?? p;
}

export default function Cards() {
  const { id } = useParams();
  const { set, status } = useSet(id);
  const settings = useAppStore((s) => s.settings);
  const saveSet = useAppStore((s) => s.saveSet);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const duplicateSet = useAppStore((s) => s.duplicateSet);
  const deleteSet = useAppStore((s) => s.deleteSet);
  const showBanner = useAppStore((s) => s.showBanner);
  const navigate = useNavigate();
  const [gen, setGen] = useState<GenState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<Record<string, { scene: string; link: string }>>({});
  const [editing, setEditing] = useState<Chunk | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const started = useRef(false);
  const ctrl = useRef<AbortController | null>(null);

  const chunks = useMemo(() => (set ? sortedChunks(set).map((c) => (preview[c.id] ? { ...c, ...preview[c.id] } : c)) : []), [set, preview]);
  const flagged = useMemo(() => new Set(overlappingIndexes(chunks.map((c) => c.scene), [...(set?.palace.stations.map((s) => s.name) ?? []), ...FALLBACK_SKELETON_WORDS])), [chunks, set]);

  const runGeneration = async (target: PalaceSet, useDemo = false) => {
    const s = useDemo ? { ...settings, provider: 'demo' as const } : settings;
    const sorted = sortedChunks(target);
    const missing = sorted.filter((c) => !c.scene);
    if (!missing.length) return;
    ctrl.current?.abort();
    ctrl.current = new AbortController();
    setGen({ running: true, done: 0, total: missing.length });
    const apply = async (res: Partial<Chunk>[]) => {
      const latest = useAppStore.getState().sets[target.id] ?? target;
      const chunksNext = latest.chunks.map((c) => {
        const hit = res.find((r) => r.order === c.order);
        return hit?.scene ? { ...c, scene: hit.scene, link: hit.link ?? c.link ?? '', stationId: hit.stationId || c.stationId } : c;
      });
      await saveSet({ ...latest, chunks: chunksNext });
    };
    try {
      const res = await generateScenes(
        { chunks: missing.map((c) => ({ order: c.order, answer: c.answer, hint: c.hint, keywords: c.keywords })), stations: target.palace.stations.filter((st) => missing.some((c) => c.stationId === st.id)), tone: 'vivid' },
        s,
        { signal: ctrl.current.signal, seed: Date.now() % 100000, onProgress: (done, total) => setGen((g) => ({ ...(g ?? { running: true }), done, total })), onNote: (text) => showBanner({ kind: 'info', text }) },
      );
      await apply(res);
      setGen({ running: false, done: res.length, total: missing.length });
      if (isLive(s)) showBanner({ kind: 'success', text: `${providerLabel(s.provider)}가 장면 ${res.length}개를 만들었어요. 마음에 안 드는 카드는 ‘다시 만들기’를 누르세요.` });
    } catch (e) {
      const err = e instanceof AiError ? e : new AiError('network', String(e));
      const partial = (err.partial as Partial<Chunk>[] | undefined) ?? [];
      if (partial.length) await apply(partial);
      setGen({ running: false, done: partial.length, total: missing.length, error: userMessage(err), kind: err.kind, countdown: err.kind === 'rate' ? err.retryAfterSec ?? 30 : undefined });
    }
  };

  useEffect(() => {
    if (!set || set.builtIn || started.current) return;
    if (set.chunks.some((c) => !c.scene)) {
      started.current = true;
      void runGeneration(set);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set?.id]);

  useEffect(() => () => ctrl.current?.abort(), []);

  // 429 카운트다운
  useEffect(() => {
    if (!gen?.countdown) return;
    const t = setTimeout(() => setGen((g) => (g ? { ...g, countdown: (g.countdown ?? 1) - 1 } : g)), 1000);
    return () => clearTimeout(t);
  }, [gen?.countdown]);

  if (status === 'loading') return <Loading />;
  if (!set) return <ErrorState text="세트를 찾을 수 없습니다. 삭제되었거나 다른 브라우저에서 만든 세트일 수 있어요." />;

  const fillRest = async () => {
    const latest = useAppStore.getState().sets[set.id] ?? set;
    const sorted = sortedChunks(latest);
    const seed = Date.now() % 9973;
    const next = latest.chunks.map((c) => {
      if (c.scene) return c;
      const i = sorted.findIndex((x) => x.id === c.id);
      const nextSt = sorted[i + 1] ? stationOf(latest, sorted[i + 1].stationId) : undefined;
      return { ...c, ...fallbackScene(c, stationOf(latest, c.stationId) ?? { name: '' }, seed, nextSt) };
    });
    await saveSet({ ...latest, chunks: next });
    setGen(null);
  };

  const regenerate = async (c: Chunk) => {
    const st = stationOf(set, c.stationId);
    if (!st) return;
    const idx = chunks.findIndex((x) => x.id === c.id);
    const nextSt = idx < chunks.length - 1 ? stationOf(set, chunks[idx + 1].stationId) : undefined;
    setBusy(c.id);
    try {
      const r = await regenerateOne(c, st, nextSt, chunks, settings, Date.now() % 100000);
      if (set.builtIn) {
        setPreview((p) => ({ ...p, [c.id]: r }));
        showBanner({ kind: 'info', text: '데모 원본은 그대로 두고 새 장면을 미리 보여 줍니다. 저장하려면 ‘복제해서 내 세트로’를 누르세요.' });
      } else {
        await saveSet({ ...set, chunks: set.chunks.map((x) => (x.id === c.id ? { ...x, ...r } : x)) });
      }
    } catch (e) {
      const err = e instanceof AiError ? e : new AiError('network', String(e));
      showBanner({
        kind: 'error',
        text: userMessage(err),
        action: err.kind === 'auth' || err.kind === 'unavailable' || err.kind === 'network' ? { label: '데모로 계속', run: () => updateSettings({ provider: 'demo' }) } : undefined,
      });
    } finally {
      setBusy(null);
    }
  };

  const duplicate = async () => {
    const copy = await duplicateSet(set.id);
    if (copy) {
      showBanner({ kind: 'success', text: `“${copy.title}”를 만들었어요. 이제 장면을 고치거나 다시 만들 수 있어요.` });
      navigate(`/set/${copy.id}/cards`);
    }
  };

  return (
    <div>
      <SetHeader set={set} />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link to={`/set/${set.id}/walk`} className="btn btn-primary btn-lg no-underline" data-testid="start-walk">
          ▶ 걷기 시작
        </Link>
        <Link to={`/set/${set.id}/quiz`} className="btn btn-lg no-underline">
          콕 집어 퀴즈
        </Link>
        <Link to={`/set/${set.id}/plan`} className="btn btn-lg no-underline">
          시험일·캘린더
        </Link>
        {set.builtIn ? (
          <button className="btn btn-lg" onClick={duplicate} data-testid="duplicate">
            복제해서 내 세트로
          </button>
        ) : (
          <button className="btn btn-ghost btn-lg text-hot" onClick={() => setConfirmDel(true)}>
            세트 삭제
          </button>
        )}
      </div>

      {gen && (gen.running || gen.error) && (
        <div className="panel mb-5 flex flex-col gap-3 p-4" data-testid="gen-panel" aria-live="polite">
          <div className="flex items-center justify-between gap-2 text-[15px] font-semibold">
            <span>{gen.running ? `장면 만드는 중 · ${providerLabel(settings.provider)}` : '장면 생성이 멈췄어요'}</span>
            <span className="text-sub">
              {gen.done}/{gen.total}
            </span>
          </div>
          <ProgressBar value={gen.done} max={gen.total} label="장면 생성 진행률" />
          {gen.error && (
            <>
              <p className="m-0 text-[15px] text-hot" role="alert">
                {gen.error}
              </p>
              <div className="flex flex-wrap gap-2">
                <button className="btn" disabled={!!gen.countdown} onClick={() => runGeneration(useAppStore.getState().sets[set.id] ?? set)}>
                  {gen.countdown ? `${gen.countdown}초 뒤 다시 시도` : '다시 시도'}
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    updateSettings({ provider: 'demo' });
                    void runGeneration(useAppStore.getState().sets[set.id] ?? set, true);
                  }}
                >
                  데모로 계속
                </button>
                <button className="btn" onClick={fillRest}>
                  남은 방은 규칙 기반으로 채우기
                </button>
                {gen.kind === 'auth' && (
                  <Link to="/settings" className="btn no-underline">
                    설정에서 키 확인
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2 text-[14px] text-sub">
        <span>카드를 누르면 뒤집혀 정답이 보입니다.</span>
        <Why>
          장면은 단서이고 정답은 따로 꺼내야 기억이 강해집니다(인출 연습). 장면마다 과장·움직임·감정을 넣고 다른 방과 소재가 겹치지 않게 해 ‘튀는 항목’으로 만듭니다(폰 레스토루프 효과).
        </Why>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" data-testid="card-grid">
        {chunks.map((c, i) => (
          <SceneCard
            key={c.id}
            setId={set.id}
            chunk={c}
            station={stationOf(set, c.stationId)}
            index={i}
            overlapped={flagged.has(i)}
            canEdit={!set.builtIn}
            busy={busy === c.id}
            onRegenerate={() => regenerate(c)}
            onEdit={() => setEditing(c)}
          />
        ))}
      </div>

      {set.sourceNote && <p className="mt-6 text-[13px] text-sub">출처 메모: {set.sourceNote}</p>}

      {editing && (
        <EditModal
          chunk={editing}
          onClose={() => setEditing(null)}
          onSave={async (patch) => {
            await saveSet({ ...set, chunks: set.chunks.map((x) => (x.id === editing.id ? { ...x, ...patch } : x)) });
            setEditing(null);
          }}
        />
      )}
      <ConfirmModal
        open={confirmDel}
        title="이 세트를 삭제할까요?"
        body={<>“{set.title}”의 장면·기록·일정이 모두 지워지며 되돌릴 수 없습니다.</>}
        phrase="삭제"
        confirmLabel="세트 삭제"
        onClose={() => setConfirmDel(false)}
        onConfirm={async () => {
          await deleteSet(set.id);
          setConfirmDel(false);
          showBanner({ kind: 'info', text: '세트를 삭제했습니다.' });
          navigate('/');
        }}
      />
    </div>
  );
}

function EditModal({ chunk, onClose, onSave }: { chunk: Chunk; onClose: () => void; onSave: (p: Partial<Chunk>) => void }) {
  const [scene, setScene] = useState(chunk.scene);
  const [answer, setAnswer] = useState(chunk.answer);
  const [keywords, setKeywords] = useState(chunk.keywords.join(', '));
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="edit-title">
      <form
        className="panel pop flex w-full max-w-lg flex-col gap-3 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          const kw = keywords.split(/[,，]/).map((k) => k.trim()).filter(Boolean);
          if (!answer.trim() || !scene.trim()) return;
          onSave({ scene: scene.trim(), answer: answer.trim(), keywords: kw.length ? kw : chunk.keywords });
        }}
      >
        <h2 id="edit-title" className="m-0 text-xl font-extrabold">
          {chunk.order}번 방 직접 고치기
        </h2>
        <label className="label" htmlFor="edit-answer">
          정답
        </label>
        <input id="edit-answer" className="field" value={answer} maxLength={80} onChange={(e) => setAnswer(e.target.value)} required />
        <label className="label" htmlFor="edit-kw">
          채점 키워드(쉼표로 구분, 2개 이상 맞히면 정답)
        </label>
        <input id="edit-kw" className="field" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
        <label className="label" htmlFor="edit-scene">
          장면(과장 + 움직임 + 감정, 2~3문장)
        </label>
        <textarea id="edit-scene" className="field min-h-[140px]" value={scene} maxLength={400} onChange={(e) => setScene(e.target.value)} required />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn btn-primary">
            저장
          </button>
        </div>
      </form>
    </div>
  );
}
