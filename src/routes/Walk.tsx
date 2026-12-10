import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { sortedChunks, stationOf, useSet } from '../components/useSet';
import { SetHeader } from '../components/SetHeader';
import { SceneSvg } from '../components/SceneSvg';
import { Badges } from '../components/SceneCard';
import { ErrorState, Loading, ProgressBar } from '../components/ui';
import { nextPending } from '../lib/schedule';
import { formatKstDateTime, relativeFromNow } from '../lib/time';
import { wrongRoomIds } from '../lib/progress';

export default function Walk() {
  const { id } = useParams();
  const { set, status } = useSet(id);
  const logPractice = useAppStore((s) => s.logPractice);
  const completeWalk = useAppStore((s) => s.completeWalk);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [finished, setFinished] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const shownAt = useRef(Date.now());

  const chunks = set ? sortedChunks(set) : [];
  const total = chunks.length;
  const chunk = chunks[idx];

  useEffect(() => {
    shownAt.current = Date.now();
    setShowHint(false);
  }, [idx]);

  const reveal = useCallback(() => setRevealed(true), []);

  const grade = useCallback(
    async (correct: boolean) => {
      if (!set || !chunk || !revealed) return;
      setResults((r) => ({ ...r, [chunk.id]: correct }));
      void logPractice(set.id, [{ chunkId: chunk.id, mode: 'walk', correct, latencyMs: Date.now() - shownAt.current }]);
      if (idx + 1 >= total) {
        setFinished(true);
        await completeWalk(set.id, chunks.map((c) => c.id));
      } else {
        setIdx(idx + 1);
        setRevealed(false);
      }
    },
    [set, chunk, revealed, idx, total, chunks, logPractice, completeWalk],
  );

  const back = useCallback(() => {
    if (idx > 0) {
      setIdx(idx - 1);
      setRevealed(true);
    }
  }, [idx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || finished) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (!revealed) reveal();
      } else if (e.key === '1' && revealed) {
        void grade(true);
      } else if (e.key === '2' && revealed) {
        void grade(false);
      } else if (e.key === 'ArrowLeft') {
        back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, reveal, grade, back, finished]);

  if (status === 'loading') return <Loading />;
  if (!set) return <ErrorState text="세트를 찾을 수 없습니다." />;
  if (!total) return <ErrorState text="이 세트에는 방이 없습니다." />;

  const doneCount = Object.keys(results).length;
  const progressValue = finished ? total : idx + (revealed ? 0.5 : 0);

  if (finished) {
    const right = Object.values(results).filter(Boolean).length;
    const latest = useAppStore.getState().sets[set.id] ?? set;
    const next = nextPending(latest.plan, new Date());
    const wrong = wrongRoomIds(latest).length;
    return (
      <div>
        <SetHeader set={set} />
        <ProgressBar value={total} max={total} label="걷기 진행률" />
        <section className="panel pop mt-5 flex flex-col gap-4 p-6" data-testid="walk-done">
          <h2 className="m-0 text-[28px] font-extrabold">완주했어요! 🎉</h2>
          <p className="m-0 text-[18px]">
            {total}개 방 중 <b className="hl">{right}개</b>를 꺼냈어요 · 인출 성공률 {Math.round((right / total) * 100)}%
          </p>
          {next && (
            <p className="m-0 text-[15px] text-sub">
              다음 복습: <b className="text-ink">{formatKstDateTime(next.dueAt)}</b> ({relativeFromNow(next.dueAt, new Date())}, {next.label})
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {wrong > 0 && (
              <Link to={`/set/${set.id}/wrong`} className="btn btn-hot btn-lg no-underline">
                오답방 {wrong}개 다시
              </Link>
            )}
            <Link to={`/set/${set.id}/quiz`} className="btn btn-primary btn-lg no-underline">
              콕 집어 퀴즈
            </Link>
            <Link to={`/set/${set.id}/plan`} className="btn btn-lg no-underline">
              시험일·캘린더
            </Link>
            <button
              className="btn btn-lg"
              onClick={() => {
                setIdx(0);
                setResults({});
                setRevealed(false);
                setFinished(false);
              }}
            >
              처음부터 다시 걷기
            </button>
          </div>
        </section>
      </div>
    );
  }

  const station = stationOf(set, chunk.stationId);
  const nextStation = idx + 1 < total ? stationOf(set, chunks[idx + 1].stationId) : undefined;

  return (
    <div>
      <SetHeader set={set} />
      <div className="mb-3 flex items-center justify-between gap-3 text-[14px] font-semibold text-sub">
        <span data-testid="walk-step">
          {idx + 1} / {total} 지점
        </span>
        <span>맞힌 방 {Object.values(results).filter(Boolean).length} · 기록 {doneCount}</span>
      </div>
      <ProgressBar value={progressValue} max={total} label="걷기 진행률" />
      <ol className="m-0 mt-3 flex list-none flex-wrap gap-1.5 p-0" aria-label="지점 순서">
        {chunks.map((c, i) => (
          <li key={c.id} className={`grid h-7 min-w-7 place-items-center rounded-full px-2 text-[12px] font-bold ${i === idx ? 'bg-ink text-paper' : results[c.id] === true ? 'bg-ok/20 text-ok' : results[c.id] === false ? 'bg-hot/15 text-hot' : 'bg-ink/5 text-sub'}`}>
            {i + 1}
          </li>
        ))}
      </ol>

      <section key={chunk.id} className="rise mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" aria-live="polite">
        <div className="panel overflow-hidden">
          <SceneSvg setId={set.id} order={chunk.order} stationName={station?.name ?? ''} scene={chunk.scene} className="block w-full" />
          <div className="flex flex-col gap-2 p-5">
            <div className="text-[13px] font-semibold text-sub">{chunk.order}번 방</div>
            <h2 className="m-0 text-[26px] font-extrabold" data-testid="walk-station">
              {station?.name}
            </h2>
            {station?.note && <p className="m-0 text-[14px] text-sub">{station.note}</p>}
            {chunk.needsUnderstanding && chunk.examPoint && (
              <div className="rounded-xl border border-pen/30 bg-pen/5 p-3 text-[14px]">
                <b>🧠 이 방은 외우는 방이 아니라 이해하는 방</b> — 먼저 해설을 읽고 외우세요: {chunk.examPoint}
              </div>
            )}
            <p className="m-0 text-[16px] leading-relaxed">{chunk.scene}</p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className={`panel flex min-h-[180px] flex-col justify-center gap-3 p-5 ${revealed ? '' : 'border-dashed'}`} data-testid="walk-answer-box">
            {revealed ? (
              <div className="pop flex flex-col gap-3">
                <div className="text-[13px] font-semibold text-sub">정답</div>
                <p className="m-0 text-[24px] font-extrabold leading-snug" data-testid="walk-answer">
                  <span className="hl">{chunk.answer}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {chunk.keywords.map((k) => (
                    <span key={k} className="chip">
                      #{k}
                    </span>
                  ))}
                </div>
                {chunk.examPoint && !chunk.needsUnderstanding && <p className="m-0 text-[14px] text-sub">📌 {chunk.examPoint}</p>}
                <Badges chunk={chunk} />
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="m-0 text-[18px] font-bold">이 장면이 가리키는 정답은?</p>
                <p className="m-0 text-[14px] text-sub">눈을 감고 장면을 떠올린 뒤, 정답을 소리 내어 말해 보세요.</p>
                {chunk.hint && (
                  <div>
                    {showHint ? (
                      <p className="m-0 text-[15px]">💡 {chunk.hint}</p>
                    ) : (
                      <button className="btn btn-ghost min-h-[36px] px-2 text-[14px] text-pen" onClick={() => setShowHint(true)}>
                        힌트 보기
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
          {revealed && chunk.link && nextStation && (
            <p className="m-0 rounded-xl bg-hl/25 px-4 py-3 text-[15px]">
              → <b>{nextStation.name}</b>(으)로: {chunk.link}
            </p>
          )}
          <p className="m-0 hidden text-[13px] text-sub md:block">
            키보드: <span className="kbd">Space</span> 정답 보기 · <span className="kbd">1</span> 맞음 · <span className="kbd">2</span> 틀림 · <span className="kbd">←</span> 이전
          </p>
        </div>
      </section>

      {/* 한 손 범위: 모바일에서는 하단 탭 바로 위에 고정 */}
      <div className="fixed inset-x-0 bottom-[56px] z-20 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur md:sticky md:bottom-4 md:mt-5 md:rounded-2xl md:border md:p-3 md:shadow-lg" data-testid="walk-actions">
        <div className="mx-auto flex max-w-[1100px] gap-2">
          <button className="btn btn-lg w-14 shrink-0 px-0" onClick={back} disabled={idx === 0} aria-label="이전 지점">
            ←
          </button>
          {!revealed ? (
            <button className="btn btn-primary btn-lg flex-1" onClick={reveal} data-testid="walk-reveal">
              정답 보기 <span className="kbd hidden border-white/40 bg-transparent text-inherit md:inline">Space</span>
            </button>
          ) : (
            <>
              <button className="btn btn-ok btn-lg flex-1" onClick={() => grade(true)} data-testid="walk-correct">
                ✓ 맞음 <span className="hidden md:inline">(1)</span>
              </button>
              <button className="btn btn-hot btn-lg flex-1" onClick={() => grade(false)} data-testid="walk-wrong">
                ✗ 틀림 <span className="hidden md:inline">(2)</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
