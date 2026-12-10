import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { sortedChunks, stationOf, useSet } from '../components/useSet';
import { SetHeader } from '../components/SetHeader';
import { AnswerPad, type PadMode } from '../components/AnswerPad';
import { Dots, ErrorState, Loading } from '../components/ui';
import { WRONG_CLEAR_STREAK, streakAfterWrong, wrongRoomIds } from '../lib/progress';
import { nextPending } from '../lib/schedule';
import { formatKstDateTime, relativeFromNow } from '../lib/time';

const GROUP = 3;

export default function WrongRoom() {
  const { id } = useParams();
  const { set, status } = useSet(id);
  const logPractice = useAppStore((s) => s.logPractice);
  const showBanner = useAppStore((s) => s.showBanner);
  const [mode, setMode] = useState<PadMode>('pick');
  const [turn, setTurn] = useState(0);
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  // 채점한 방은 '다음 오답'을 누를 때까지 붙잡아 둔다(3연속 정답으로 빠져도 결과를 보여 준다)
  const [pinned, setPinned] = useState<string | null>(null);

  const wrongIds = useMemo(() => (set ? wrongRoomIds(set) : []), [set]);
  const group = wrongIds.slice(0, GROUP);

  if (status === 'loading') return <Loading />;
  if (!set) return <ErrorState text="세트를 찾을 수 없습니다." />;

  const byId = new Map(sortedChunks(set).map((c) => [c.id, c]));
  const currentId = pinned ?? (group.length ? group[turn % group.length] : undefined);
  const chunk = currentId ? byId.get(currentId) : undefined;

  if (!chunk) {
    const next = nextPending(set.plan, new Date());
    return (
      <div>
        <SetHeader set={set} />
        <section className="panel pop flex flex-col items-start gap-3 p-6" data-testid="wrong-empty">
          <h2 className="m-0 text-[26px] font-extrabold">오답방이 비었어요 🎉</h2>
          <p className="m-0 text-[16px] text-sub">틀린 방은 같은 방을 {WRONG_CLEAR_STREAK}번 연속 맞히면 여기서 빠집니다.</p>
          {next && (
            <p className="m-0 text-[15px]">
              다음 복습 <b>{formatKstDateTime(next.dueAt)}</b> <span className="text-sub">({relativeFromNow(next.dueAt, new Date())})</span>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Link to={`/set/${set.id}/walk`} className="btn btn-primary btn-lg no-underline">
              다시 걷기
            </Link>
            <Link to={`/set/${set.id}/quiz`} className="btn btn-lg no-underline">
              콕 집어 퀴즈
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div>
      <SetHeader set={set} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-[15px] text-sub">
          틀린 방 <b className="text-ink">{wrongIds.length}개</b> · {GROUP}개씩 묶어 다시 냅니다. 같은 방을 {WRONG_CLEAR_STREAK}번 연속 맞히면 오답방에서 빠져요.
        </p>
        <div className="flex gap-1 rounded-full border border-line bg-card p-1" role="tablist" aria-label="답하는 방식">
          {(
            [
              ['pick', '주관식'],
              ['choice', '4지선다'],
            ] as [PadMode, string][]
          ).map(([m, label]) => (
            <button key={m} role="tab" aria-selected={mode === m} className={`rounded-full px-3.5 py-2 text-[14px] font-semibold ${mode === m ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/5'}`} onClick={() => setMode(m)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <AnswerPad
          set={set}
          chunk={chunk}
          mode={mode}
          seed={seed}
          nextLabel="다음 오답"
          onGraded={async (r) => {
            setPinned(chunk.id);
            await logPractice(set.id, [{ chunkId: chunk.id, mode: 'wrong', correct: r.correct }]);
            const latest = useAppStore.getState().sets[set.id];
            if (latest && r.correct && streakAfterWrong(latest.logs, chunk.id) >= WRONG_CLEAR_STREAK) {
              showBanner({ kind: 'success', text: `${chunk.order}번 방(${stationOf(set, chunk.stationId)?.name})을 3번 연속 맞혀 오답방에서 뺐어요!` });
            }
          }}
          onNext={() => {
            setPinned(null);
            setTurn((t) => t + 1);
            setSeed(Date.now() % 100000);
          }}
        />
        <aside className="panel h-fit p-4" aria-label="오답방 목록">
          <h2 className="m-0 mb-3 text-[17px] font-extrabold">오답방</h2>
          <ul className="m-0 grid list-none gap-2 p-0" data-testid="wrong-list">
            {wrongIds.map((wid) => {
              const c = byId.get(wid)!;
              const streak = Math.max(0, streakAfterWrong(set.logs, wid));
              return (
                <li key={wid} className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 ${wid === chunk.id ? 'bg-hl/30' : 'bg-ink/5'}`} data-testid="wrong-item">
                  <span className="truncate text-[15px] font-semibold">
                    {c.order}. {stationOf(set, c.stationId)?.name}
                  </span>
                  <Dots value={streak} />
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
    </div>
  );
}
