import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BUILTIN, useAppStore } from '../store/useAppStore';
import type { PalaceSet } from '../types';
import { roomsDueToday, setStats, wrongRoomIds } from '../lib/progress';
import { nextPending } from '../lib/schedule';
import { formatKstDateTime, relativeFromNow } from '../lib/time';
import { paletteFor } from '../components/SceneSvg';
import { Why } from '../components/ui';

function RouteStrip({ set }: { set: PalaceSet }) {
  const n = set.palace.stations.length;
  const [bg1, bg2, accent] = paletteFor(set.id, 0);
  const pts = Array.from({ length: n }, (_, i) => {
    const x = 24 + (i * 272) / Math.max(1, n - 1);
    const y = 54 + Math.sin(i * 1.3) * 18;
    return [x, y] as const;
  });
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox="0 0 320 108" className="block w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`rs-${set.id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={bg1} />
          <stop offset="1" stopColor={bg2} />
        </linearGradient>
      </defs>
      <rect width="320" height="108" fill={`url(#rs-${set.id})`} />
      <path d={d} fill="none" stroke="#16181D" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" />
      {pts.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={i === 0 ? 13 : 10} fill={i === 0 ? accent : '#FFFFFF'} stroke="#16181D" strokeWidth="2.5" />
          <text x={x} y={y + 1} fontSize="11" fontWeight="800" textAnchor="middle" dominantBaseline="middle" fill={i === 0 ? '#FFFFFF' : '#16181D'} fontFamily="system-ui, sans-serif">
            {i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}

export default function Home() {
  const ready = useAppStore((s) => s.ready);
  const index = useAppStore((s) => s.index);
  const loadAll = useAppStore((s) => s.loadAll);
  const navigate = useNavigate();
  const [sets, setSets] = useState<PalaceSet[] | null>(null);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    loadAll().then((s) => alive && setSets(s));
    return () => {
      alive = false;
    };
  }, [ready, index, loadAll]);

  const now = useMemo(() => new Date(), [sets]); // eslint-disable-line react-hooks/exhaustive-deps
  const due = (sets ?? []).map((s) => ({ s, rooms: roomsDueToday(s, now) })).filter((x) => x.rooms.length > 0);
  const dueCount = due.reduce((n, x) => n + x.rooms.length, 0);
  const recent = (sets ?? []).filter((s) => !s.builtIn || s.logs.length > 0 || s.plan).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div className="flex flex-col gap-8">
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <p className="m-0 mb-2 text-[14px] font-semibold text-sub">로키패스 — 기억의 궁전 자격증 암기 트레이너</p>
          <h1 className="m-0 text-[clamp(30px,5vw,50px)] font-extrabold leading-[1.08] tracking-tight">
            시험 전날, <span className="hl">목록이 사라지지 않게.</span>
          </h1>
          <p className="m-0 mt-3 max-w-[38rem] text-[16px] text-sub">요약을 익숙한 공간의 장면으로 바꿔 머릿속으로 걷고, 콕 집어 꺼내고, 시험일까지 다시 걷도록 일정을 짜 드려요. 로그인·API 키 없이 바로 됩니다.</p>
        </div>
        <div className="panel flex items-center gap-4 p-4" data-testid="today">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-hl text-[28px] font-extrabold text-[#16181D]" data-testid="due-count">
            {sets ? dueCount : '·'}
          </div>
          <div>
            <div className="text-[18px] font-extrabold">오늘 인출할 방 {sets ? dueCount : '…'}개</div>
            <div className="text-[14px] text-sub">
              {dueCount > 0 ? (
                <>
                  {due.slice(0, 2).map((x, i) => (
                    <Link key={x.s.id} to={`/set/${x.s.id}/${wrongRoomIds(x.s).length ? 'wrong' : 'walk'}`} className="text-pen">
                      {i ? ', ' : ''}
                      {x.s.title} {x.rooms.length}개
                    </Link>
                  ))}
                  {due.length > 2 ? ` 외 ${due.length - 2}세트` : ''}
                </>
              ) : (
                '예정된 복습이 없어요. 아래 데모로 첫 걷기를 해 보세요.'
              )}
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="demo-title">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="demo-title" className="m-0 text-[22px] font-extrabold">
            데모 3종 — 키 없이 1클릭 체험
          </h2>
          <Why>
            시험마다 외울 목록의 모양이 다릅니다. IT(계층)·금융(법규)·한국사(연대순)로 나눠 “어떤 시험이든 된다”는 것을 한 화면에서 보여 줍니다.
          </Why>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {BUILTIN.map((b) => (
            <button
              key={b.id}
              type="button"
              data-testid="demo-card"
              onClick={() => navigate(`/set/${b.id}/cards`)}
              className="panel group flex flex-col overflow-hidden p-0 text-left transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-pen/40"
            >
              <RouteStrip set={b} />
              <div className="flex flex-1 flex-col gap-1 p-4">
                <span className="text-[13px] font-semibold text-sub">{b.exam}</span>
                <span className="text-[19px] font-extrabold leading-snug">{b.title}</span>
                <span className="text-[14px] text-sub">{b.subtitle}</span>
                <span className="mt-3 inline-flex items-center gap-1 text-[15px] font-bold text-pen">
                  바로 체험 <span aria-hidden="true">→</span>
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="panel flex flex-col gap-3 p-5">
          <h2 className="m-0 text-[20px] font-extrabold">내 자료로 만들기</h2>
          <ol className="m-0 grid gap-1.5 pl-5 text-[15px] text-sub">
            <li>요약·목록을 붙여넣으면 10~20개 암기 청크로 나눕니다.</li>
            <li>우리 집·출근길·사무실 중 익숙한 경로를 고릅니다.</li>
            <li>지점마다 과장된 장면을 붙입니다(키가 있으면 AI, 없으면 규칙 기반).</li>
          </ol>
          <div>
            <Link to="/new" className="btn btn-primary btn-lg no-underline" data-testid="new-cta">
              + 내 자료로 만들기
            </Link>
          </div>
        </div>
        <div className="panel flex flex-col gap-3 p-5">
          <h2 className="m-0 text-[20px] font-extrabold">왜 장소법인가</h2>
          <ul className="m-0 grid list-none gap-2 p-0 text-[15px]">
            <li>
              <b>2배 이상</b> — 하루 30분×6주 훈련 뒤 단어 26개 → 62개 <span className="text-sub">(Dresler et al., 2017, Neuron)</span>
            </li>
            <li>
              <b>2.8배</b> — 장소에 ‘이야기 연결’을 더했을 때 <span className="text-sub">(Monash Univ., 2021)</span>
            </li>
            <li>
              <b>튀는 장면</b> — 목록에서 돌출된 항목이 더 잘 기억된다 <span className="text-sub">(von Restorff, 1933)</span>
            </li>
          </ul>
          <Link to="/manual" className="text-[14px] font-semibold text-pen">
            사용설명서·시연 영상 보기 →
          </Link>
        </div>
      </section>

      <section aria-labelledby="recent-title">
        <h2 id="recent-title" className="m-0 mb-3 text-[20px] font-extrabold">
          최근 세트
        </h2>
        {!sets ? (
          <div className="h-20 animate-pulse rounded-2xl bg-ink/5" />
        ) : recent.length === 0 ? (
          <p className="m-0 text-[15px] text-sub">아직 연습한 세트가 없어요. 데모 하나를 열어 걷기를 시작해 보세요.</p>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
            {recent.map((s) => {
              const st = setStats(s);
              const next = nextPending(s.plan, now);
              return (
                <li key={s.id} className="panel flex flex-col gap-2 p-4" data-testid="recent-set">
                  <div className="flex items-baseline justify-between gap-2">
                    <Link to={`/set/${s.id}/cards`} className="truncate text-[17px] font-extrabold text-ink no-underline hover:underline">
                      {s.title}
                    </Link>
                    {s.builtIn && <span className="chip">데모</span>}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-sub">
                    <span>인출 성공률 {Math.round(st.rate * 100)}%</span>
                    <span>오답 잔량 {st.wrongLeft}</span>
                    <span>
                      D-day 진행 {st.planDone}/{st.planTotal}
                    </span>
                  </div>
                  {next && (
                    <div className="text-[14px]">
                      다음 복습 <b>{formatKstDateTime(next.dueAt)}</b> <span className="text-sub">({relativeFromNow(next.dueAt, now)})</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
