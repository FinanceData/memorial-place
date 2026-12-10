import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Chunk } from '../types';
import { Empty, PageTitle } from '../components/ui';
import { Steps } from './NewSource';
import { useDraft } from '../components/useDraft';
import { move, useDragReorder } from '../components/reorder';
import { ACT_SIZE, TARGET_MIN, actSizeFor, extractKeywords, needsCheck, planActs } from '../lib/chunking';
import { dDay } from '../lib/time';

const splitList = (s: string) =>
  s
    .split(/[,，、]/)
    .map((x) => x.trim())
    .filter(Boolean);

function mergeTwo(a: Chunk, b: Chunk): Chunk {
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
  return {
    ...a,
    answer: `${a.answer} / ${b.answer}`.slice(0, 120),
    alias: uniq([...(a.alias ?? []), ...(b.alias ?? [])]).slice(0, 6),
    keywords: uniq([...a.keywords, ...b.keywords]).slice(0, 6),
    hint: a.hint && b.hint ? `${a.hint} · ${b.hint}` : a.hint || b.hint,
    examPoint: [a.examPoint, b.examPoint].filter(Boolean).join(' / '),
    needsUnderstanding: a.needsUnderstanding || b.needsUnderstanding || undefined,
    tags: uniq([...(a.tags ?? []), ...(b.tags ?? [])]),
  };
}

function ChunkRow({ c, i, total, onChange, onMove, onMerge, onDelete, drag, over }: {
  c: Chunk; i: number; total: number;
  onChange: (patch: Partial<Chunk>) => void;
  onMove: (to: number) => void;
  onMerge: () => void;
  onDelete: () => void;
  drag: ReturnType<ReturnType<typeof useDragReorder>['handlers']>;
  over: boolean;
}) {
  const [kw, setKw] = useState(c.keywords.join(', '));
  const [alias, setAlias] = useState((c.alias ?? []).join(', '));
  const weak = c.keywords.length < 2 && !(c.alias ?? []).length;
  return (
    <li className={`panel flex gap-3 p-3 transition ${over ? 'ring-2 ring-pen' : ''}`} data-testid="chunk-row" {...drag}>
      <div className="flex w-9 shrink-0 flex-col items-center gap-1 pt-1">
        <span className="cursor-grab select-none text-sub" title="끌어서 순서 바꾸기" aria-hidden>
          ⋮⋮
        </span>
        <span className="text-[18px] font-extrabold tabular-nums">{i + 1}</span>
      </div>
      <div className="grid min-w-0 flex-1 gap-2">
        <label className="sr-only" htmlFor={`a-${c.id}`}>
          {i + 1}번 정답 문장
        </label>
        <input id={`a-${c.id}`} className="field font-semibold" value={c.answer} maxLength={120} onChange={(e) => onChange({ answer: e.target.value })} data-testid="chunk-answer" />
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <label className="label text-[13px]" htmlFor={`k-${c.id}`}>
              채점 키워드 <span className="font-normal text-sub">(쉼표로 구분, 2개 이상 맞히면 정답)</span>
            </label>
            <input
              id={`k-${c.id}`}
              className="field"
              value={kw}
              onChange={(e) => setKw(e.target.value)}
              onBlur={() => onChange({ keywords: splitList(kw).slice(0, 8) })}
            />
          </div>
          <div>
            <label className="label text-[13px]" htmlFor={`al-${c.id}`}>
              정답 인정 표현 <span className="font-normal text-sub">(선택)</span>
            </label>
            <input id={`al-${c.id}`} className="field" value={alias} onChange={(e) => setAlias(e.target.value)} onBlur={() => onChange({ alias: splitList(alias).slice(0, 8) })} />
          </div>
        </div>
        <details>
          <summary className="cursor-pointer text-[14px] text-sub">원문·시험 포인트 보기</summary>
          <textarea className="field mt-2 min-h-[72px]" value={c.examPoint ?? ''} maxLength={400} onChange={(e) => onChange({ examPoint: e.target.value })} aria-label={`${i + 1}번 시험 포인트`} />
        </details>
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          {c.needsUnderstanding && <span className="chip border-pen/40 text-pen">🧠 이해형</span>}
          {needsCheck(c) && <span className="chip border-hot/40 text-hot">확인 필요</span>}
          {weak && <span className="text-hot">키워드가 2개 미만이면 주관식 채점이 어려워요.</span>}
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-1">
        <button type="button" className="btn btn-ghost min-h-0 px-2 py-1" onClick={() => onMove(i - 1)} disabled={i === 0} aria-label={`${i + 1}번을 위로`}>
          ↑
        </button>
        <button type="button" className="btn btn-ghost min-h-0 px-2 py-1" onClick={() => onMove(i + 1)} disabled={i === total - 1} aria-label={`${i + 1}번을 아래로`}>
          ↓
        </button>
        <button type="button" className="btn btn-ghost min-h-0 px-2 py-1 text-[13px]" onClick={onMerge} disabled={i === total - 1} aria-label={`${i + 1}번과 ${i + 2}번 합치기`} title="아래 항목과 합치기">
          ⤓합침
        </button>
        <button type="button" className="btn btn-ghost min-h-0 px-2 py-1 text-hot" onClick={onDelete} aria-label={`${i + 1}번 삭제`}>
          ✕
        </button>
      </div>
    </li>
  );
}

export default function NewChunks() {
  const [draft, update] = useDraft();
  const navigate = useNavigate();
  const chunks = draft.chunks;
  const setChunks = (next: Chunk[]) => update({ chunks: next.map((c, i) => ({ ...c, order: i + 1 })) });
  const { handlers, over } = useDragReorder((from, to) => setChunks(move(chunks, from, to)));
  const days = draft.examDate ? dDay(draft.examDate, new Date()) : undefined;
  const actSize = actSizeFor(days);
  const acts = useMemo(() => planActs(chunks.length, actSize), [chunks.length, actSize]);
  const empties = chunks.filter((c) => !c.answer.trim()).length;

  if (!chunks.length) {
    return (
      <div>
        <Steps at={2} />
        <Empty title="아직 나눈 청크가 없어요" body="먼저 자료를 붙여넣고 분해하기를 누르세요." action={<Link to="/new" className="btn btn-primary no-underline">자료 입력으로</Link>} />
      </div>
    );
  }

  return (
    <div>
      <Steps at={2} />
      <PageTitle title="청크 확인" kicker={`2단계 · ${draft.analyzedWith ?? '규칙 기반'}으로 ${chunks.length}개로 나눴어요`}>
        한 청크 = 한 지점에 놓을 한 덩어리입니다. 문장을 고치고, 겹치는 항목은 합치고, 순서를 정하세요. 끌어서 옮기거나 ↑↓ 버튼을 쓰세요.
      </PageTitle>
      <div className="mb-4 flex flex-col gap-2" data-testid="chunk-count">
        {chunks.length < TARGET_MIN && (
          <p className="m-0 rounded-xl border border-hot/40 bg-hot/10 p-3 text-[15px]">
            {chunks.length}개는 적은 편이에요. <b>10~20개</b>를 권장합니다. 그대로 진행해도 되지만, 지점이 남습니다.
          </p>
        )}
        {chunks.length > ACT_SIZE || acts.length > 1 ? (
          <p className="m-0 rounded-xl border border-pen/40 bg-pen/10 p-3 text-[15px]">
            {chunks.length}개는 한 번에 걷기엔 많아요. <b>{acts.length}막</b>으로 나눠 따로 걷습니다({acts.map((a, k) => `${k + 1}막 ${a.length}개`).join(' · ')}).
            {days !== undefined && days < 7 && ' 시험이 7일 안이라 10개씩 나눴어요.'}
          </p>
        ) : (
          chunks.length >= TARGET_MIN && <p className="m-0 text-[15px] text-ok">✓ {chunks.length}개 — 한 번에 걷기 좋은 양이에요.</p>
        )}
      </div>
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {chunks.map((c, i) => (
          <ChunkRow
            key={c.id}
            c={c}
            i={i}
            total={chunks.length}
            drag={handlers(i)}
            over={over === i}
            onChange={(patch) => setChunks(chunks.map((x) => (x.id === c.id ? { ...x, ...patch } : x)))}
            onMove={(to) => setChunks(move(chunks, i, to))}
            onMerge={() => setChunks([...chunks.slice(0, i), mergeTwo(c, chunks[i + 1]), ...chunks.slice(i + 2)])}
            onDelete={() => setChunks(chunks.filter((x) => x.id !== c.id))}
          />
        ))}
      </ol>
      <div className="mt-3">
        <button
          type="button"
          className="btn"
          onClick={() => setChunks([...chunks, { id: `c${Date.now().toString(36)}`, order: chunks.length + 1, stationId: '', answer: '', keywords: [], scene: '', tags: [] }])}
        >
          + 항목 추가
        </button>
      </div>
      <div className="sticky bottom-[64px] z-10 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 p-3 backdrop-blur md:bottom-4">
        <Link to="/new" className="btn btn-ghost no-underline">
          ← 자료 고치기
        </Link>
        <div className="flex items-center gap-3">
          {empties > 0 && <span className="text-[14px] text-hot">빈 정답 {empties}개를 채우거나 지워 주세요.</span>}
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={empties > 0}
            onClick={() => {
              setChunks(chunks.map((c) => (c.keywords.length ? c : { ...c, keywords: extractKeywords(undefined, c.answer) })));
              navigate('/new/palace');
            }}
            data-testid="to-palace"
          >
            지점 배정 →
          </button>
        </div>
      </div>
    </div>
  );
}
