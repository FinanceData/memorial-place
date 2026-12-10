import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { sortedChunks, stationOf, useSet } from '../components/useSet';
import { SetHeader } from '../components/SetHeader';
import { AnswerPad, type PadMode } from '../components/AnswerPad';
import { ErrorState, Loading, Why } from '../components/ui';
import { buildChoices, rng, shuffle } from '../lib/grading';
import type { Chunk, PalaceSet } from '../types';

type Mode = PadMode | 'skip';

function pickIndex(n: number, avoid: number, seed: number): number {
  if (n <= 1) return 0;
  const r = rng(seed);
  let i = Math.floor(r() * n);
  if (i === avoid) i = (i + 1 + Math.floor(r() * (n - 1))) % n;
  return i;
}

export default function Quiz() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { set, status } = useSet(id);
  const logPractice = useAppStore((s) => s.logPractice);
  const fixed = Number(params.get('s'));
  const [mode, setMode] = useState<Mode>((params.get('mode') as Mode) || 'pick');
  const [seed, setSeed] = useState(() => (fixed ? fixed : Date.now() % 100000));
  const [score, setScore] = useState({ right: 0, total: 0 });
  const chunks = useMemo(() => (set ? sortedChunks(set) : []), [set]);
  const [current, setCurrent] = useState<number>(() => (fixed ? fixed - 1 : -1));

  if (status === 'loading') return <Loading />;
  if (!set) return <ErrorState text="세트를 찾을 수 없습니다." />;
  if (chunks.length < 2) return <ErrorState text="퀴즈를 내려면 방이 2개 이상 필요합니다." />;

  const idx = current >= 0 && current < chunks.length ? current : pickIndex(chunks.length, -1, seed);
  const chunk = chunks[idx];

  const next = () => {
    const s = Date.now() % 100000;
    setSeed(s);
    setCurrent(pickIndex(chunks.length, idx, s));
  };

  const record = (correct: boolean, target: Chunk, m: 'quiz' | 'skip') => {
    setScore((sc) => ({ right: sc.right + (correct ? 1 : 0), total: sc.total + 1 }));
    void logPractice(set.id, [{ chunkId: target.id, mode: m, correct }]);
  };

  return (
    <div>
      <SetHeader set={set} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-full border border-line bg-card p-1" role="tablist" aria-label="퀴즈 방식">
          {(
            [
              ['pick', '콕 집어(주관식)'],
              ['choice', '4지선다'],
              ['skip', '중간 방 건너뛰기'],
            ] as [Mode, string][]
          ).map(([m, label]) => (
            <button key={m} role="tab" aria-selected={mode === m} className={`rounded-full px-3.5 py-2 text-[14px] font-semibold ${mode === m ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/5'}`} onClick={() => setMode(m)}>
              {label}
            </button>
          ))}
        </div>
        <div className="text-[15px] font-semibold" data-testid="quiz-score">
          이번 판 {score.right}/{score.total}
        </div>
      </div>
      {mode === 'skip' ? (
        <SkipQuiz set={set} chunks={chunks} seed={seed} onNext={next} onRecord={(c, t) => record(c, t, 'skip')} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <AnswerPad set={set} chunk={chunk} mode={mode} seed={seed} onGraded={(r) => record(r.correct, chunk, 'quiz')} onNext={next} />
          <aside className="flex flex-col gap-3 text-[14px] text-sub">
            <div className="panel p-4">
              <b className="text-ink">콕 집어 꺼내기</b>
              <p className="m-0 mt-1">순서대로 걸을 때보다 무작위로 한 방을 꺼낼 때 기억이 더 단단해집니다. 틀린 방은 오답방에 모이고, 10분 뒤·내일 다시 나옵니다.</p>
            </div>
            <Why>시험장에서는 목록이 순서대로 나오지 않습니다. 무작위 인출은 ‘재인(보면 아는 것)’이 아니라 ‘인출(스스로 꺼내는 것)’을 훈련시킵니다.</Why>
            <Link to={`/set/${set.id}/wrong`} className="text-pen">
              오답방으로 →
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}

/** 중간 방 건너뛰기: "n번 방에서 k칸 건너뛴 방" — 순서 기억 검사 */
function SkipQuiz({ set, chunks, seed, onNext, onRecord }: { set: PalaceSet; chunks: Chunk[]; seed: number; onNext: () => void; onRecord: (correct: boolean, target: Chunk) => void }) {
  const r = rng(seed + 13);
  const n = chunks.length;
  const jump = Math.min(n - 1, 2 + Math.floor(r() * 2));
  const from = Math.floor(r() * (n - jump));
  const to = from + jump;
  const target = chunks[to];
  const near = [chunks[to - 1], chunks[to + 1]].filter((c): c is Chunk => !!c && c.id !== chunks[from].id);
  const pool = shuffle(chunks.filter((c) => c.id !== target.id && !near.includes(c) && c.id !== chunks[from].id), seed);
  const options = shuffle([target, ...near, ...pool].slice(0, 4), seed + 5);
  const [picked, setPicked] = useState<Chunk | null>(null);
  const [jumps, setJumps] = useState<number[]>([]);
  const fromSt = stationOf(set, chunks[from].stationId);
  const toSt = stationOf(set, target.stationId);
  const correct = picked?.id === target.id;
  void buildChoices;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" key={seed}>
      <div className="flex flex-col gap-4">
        <div className="panel flex flex-col gap-2 p-5">
          <div className="text-[13px] font-semibold text-sub">순서 검사</div>
          <h2 className="m-0 text-[22px] font-extrabold leading-snug" data-testid="skip-question">
            지금 {from + 1}번 방 ‘{fromSt?.name}’에 서 있어요. {jump}칸 건너뛴 {to + 1}번 방에는 무엇이 있었나요?
          </h2>
          <p className="m-0 text-[14px] text-sub">머릿속에서 {jump}걸음 걸어가 보세요. 다음 방 이름은 일부러 보여 주지 않습니다.</p>
        </div>
        <div className="grid gap-2">
          {options.map((c, i) => {
            const tone = picked ? (c.id === target.id ? 'border-ok bg-ok/10' : picked.id === c.id ? 'border-hot bg-hot/10' : 'opacity-60') : 'hover:border-pen';
            return (
              <button
                key={c.id}
                type="button"
                disabled={!!picked}
                className={`btn btn-lg justify-start text-left font-medium ${tone}`}
                onClick={() => {
                  setPicked(c);
                  const ok = c.id === target.id;
                  if (ok) setJumps((j) => [...j, jump]);
                  onRecord(ok, target);
                }}
                data-testid="skip-choice"
              >
                <span className="mr-1 font-extrabold text-sub">{'ABCD'[i]}</span> {c.answer}
              </button>
            );
          })}
        </div>
        {picked && (
          <div className={`panel pop flex flex-col gap-2 p-5 ${correct ? 'border-ok/50' : 'border-hot/50'}`} role="status" data-testid="skip-result">
            <p className={`m-0 text-[20px] font-extrabold ${correct ? 'text-ok' : 'text-hot'}`}>{correct ? `정답! ${jump}칸 점프 성공 ✓` : '순서가 어긋났어요 ✗'}</p>
            {!correct && (
              <p className="m-0 text-[15px]">
                고른 답은 {picked.order}번 방({stationOf(set, picked.stationId)?.name})의 것이에요 — 목표와 {Math.abs(picked.order - target.order)}칸 차이. {to + 1}번 방은 ‘{toSt?.name}’입니다.
              </p>
            )}
            {target.examPoint && <p className="m-0 text-[14px] text-sub">📌 {target.examPoint}</p>}
            <div>
              <button
                className="btn btn-primary btn-lg"
                onClick={() => {
                  setPicked(null);
                  onNext();
                }}
              >
                다음 문제 →
              </button>
            </div>
          </div>
        )}
      </div>
      <aside className="panel h-fit p-4 text-[14px] text-sub">
        <b className="text-ink">이번 판 점프 기록</b>
        <p className="m-0 mt-1">{jumps.length ? jumps.map((j) => `+${j}칸`).join(' · ') : '아직 없어요. 맞히면 몇 칸을 건너뛰었는지 남깁니다.'}</p>
      </aside>
    </div>
  );
}
