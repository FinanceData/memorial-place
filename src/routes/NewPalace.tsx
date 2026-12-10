import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Chunk, PalaceSet, Station } from '../types';
import { Empty, PageTitle } from '../components/ui';
import { Steps } from './NewSource';
import { useDraft } from '../components/useDraft';
import { move, useDragReorder } from '../components/reorder';
import { STATION_NAME_MAX, TEMPLATES, validateStations, type TemplateId } from '../data/templates';
import { actSizeFor, planActs } from '../lib/chunking';
import { dDay, formatKstDate } from '../lib/time';
import { KEYS, readLocal, writeLocal } from '../store/persistence';
import { useAppStore } from '../store/useAppStore';

interface SavedRoute {
  id: string;
  name: string;
  stations: Station[];
  savedAt: string;
}

const renumber = (stations: Station[]): Station[] => stations.map((s, i) => ({ ...s, id: `s${i + 1}`, order: i + 1 }));
const sameRoute = (a: Station[], b: Station[]) => a.length === b.length && a.every((s, i) => s.name.trim() === b[i].name.trim());

function StationRow({ s, i, total, errors, onChange, onMove, onDelete, drag, over }: {
  s: Station; i: number; total: number; errors: string[];
  onChange: (patch: Partial<Station>) => void;
  onMove: (to: number) => void;
  onDelete: () => void;
  drag: ReturnType<ReturnType<typeof useDragReorder>['handlers']>;
  over: boolean;
}) {
  const bad = errors.length > 0;
  return (
    <li className={`flex items-start gap-2 rounded-xl border bg-card p-2 ${over ? 'border-pen ring-2 ring-pen' : bad ? 'border-hot' : 'border-line'}`} data-testid="station-row" {...drag}>
      <span className="mt-2 w-5 cursor-grab select-none text-center text-sub" title="끌어서 순서 바꾸기" aria-hidden>
        ⋮⋮
      </span>
      <span className="mt-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-[14px] font-bold text-paper">{i + 1}</span>
      <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:gap-2">
        <input
          className="field"
          value={s.name}
          maxLength={STATION_NAME_MAX}
          onChange={(e) => onChange({ name: e.target.value })}
          aria-label={`${i + 1}번 지점 이름`}
          aria-invalid={bad || undefined}
          placeholder="지점 이름(예: 현관)"
          data-testid="station-name"
        />
        <input className="field text-[15px]" value={s.note ?? ''} maxLength={40} onChange={(e) => onChange({ note: e.target.value })} aria-label={`${i + 1}번 지점 설명`} placeholder="한 줄 설명(선택)" />
        {bad && <p className="m-0 text-[13px] text-hot sm:col-span-2">{errors.join(' ')}</p>}
      </div>
      <div className="flex shrink-0 gap-0.5">
        <button type="button" className="btn btn-ghost min-h-0 px-2 py-1" onClick={() => onMove(i - 1)} disabled={i === 0} aria-label={`${i + 1}번 지점을 위로`}>
          ↑
        </button>
        <button type="button" className="btn btn-ghost min-h-0 px-2 py-1" onClick={() => onMove(i + 1)} disabled={i === total - 1} aria-label={`${i + 1}번 지점을 아래로`}>
          ↓
        </button>
        <button type="button" className="btn btn-ghost min-h-0 px-2 py-1 text-hot" onClick={onDelete} aria-label={`${i + 1}번 지점 삭제`}>
          ✕
        </button>
      </div>
    </li>
  );
}

export default function NewPalace() {
  const [draft, update, reset] = useDraft();
  const navigate = useNavigate();
  const createSet = useAppStore((s) => s.createSet);
  const showBanner = useAppStore((s) => s.showBanner);
  const [saved, setSaved] = useState<SavedRoute[]>(() => readLocal<SavedRoute[]>(KEYS.templates, []));
  const [busy, setBusy] = useState(false);
  const stations = draft.stations;
  const setStations = (next: Station[]) => update({ stations: renumber(next) });

  useEffect(() => {
    if (!draft.stations.length && draft.templateId !== 'custom') {
      const t = TEMPLATES.find((x) => x.id === draft.templateId) ?? TEMPLATES[0];
      update({ templateId: t.id, stations: t.stations.map((s) => ({ ...s })) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { handlers, over } = useDragReorder((from, to) => setStations(move(stations, from, to)));
  const days = draft.examDate ? dDay(draft.examDate, new Date()) : undefined;
  const acts = useMemo(() => planActs(draft.chunks.length, actSizeFor(days)), [draft.chunks.length, days]);
  const need = Math.max(0, ...acts.map((a) => a.length));
  const errors = validateStations(stations);
  const rowErrors = (i: number) => errors.filter((e) => e.startsWith(`${i + 1}번 지점`)).map((e) => e.replace(/^\d+번 지점 /, ''));
  const short = need - stations.length;
  const distinct = stations.length >= draft.chunks.length; // 지점이 충분하면 막마다 다른 지점을 쓴다
  const reason = !stations.length
    ? '지점을 하나 이상 넣어 주세요.'
    : short > 0
      ? `지점이 ${stations.length}개라 청크 ${need}개를 다 놓을 수 없어요. 지점을 ${short}개 더 추가하거나 청크를 합치세요.`
      : errors.length
        ? '지점 이름을 고쳐 주세요(빈 이름·20자 초과·중복 불가).'
        : '';

  const pickTemplate = (id: TemplateId) => {
    const t = TEMPLATES.find((x) => x.id === id)!;
    update({ templateId: id, stations: t.stations.map((s) => ({ ...s })) });
  };

  const create = async () => {
    if (reason || busy) return;
    setBusy(true);
    try {
      const route = renumber(stations.map((s) => ({ ...s, name: s.name.trim(), note: s.note?.trim() || undefined })));
      const tpl = TEMPLATES.find((t) => t.id === draft.templateId);
      const edited = !tpl || !sameRoute(tpl.stations, route);
      const routeName = draft.templateId === 'custom' || !tpl ? `내 경로 ${route.length}지점` : edited ? `${tpl.name} (수정)` : tpl.name;
      const created: PalaceSet[] = [];
      let cursor = 0;
      for (let a = 0; a < acts.length; a++) {
        const idxs = acts[a];
        const used = distinct ? route.slice(cursor, cursor + idxs.length) : route.slice(0, idxs.length);
        cursor += idxs.length;
        const palaceStations = renumber(used);
        const chunks: Chunk[] = idxs.map((ci, k) => ({ ...draft.chunks[ci], id: `c${k + 1}`, order: k + 1, stationId: palaceStations[k].id, scene: '', link: '' }));
        const firstLast = `${palaceStations[0].name} → ${palaceStations[palaceStations.length - 1].name}`;
        const title = (draft.title.trim() || draft.topic.trim() || '내 세트') + (acts.length > 1 ? ` · ${a + 1}막` : '');
        const s = await createSet({
          title,
          subtitle: `${firstLast} · ${chunks.length}지점`,
          exam: draft.exam.trim() || undefined,
          topic: draft.topic.trim() || undefined,
          examDate: draft.examDate || undefined,
          sourceNote: `직접 붙여넣은 자료를 ${draft.analyzedWith ?? '규칙 기반'}으로 나눠 ${formatKstDate(new Date())}에 만든 세트입니다. 수치·법령은 원문과 대조하세요.`,
          palace: {
            templateId: edited ? 'custom' : (draft.templateId as TemplateId),
            name: used.length < route.length ? `${routeName} (${route.length}지점 중 ${used.length}지점 사용)` : routeName,
            reason: tpl && !edited ? tpl.reason : '내가 매일 지나가는 순서 그대로라 지점이 저절로 떠오른다.',
            stations: palaceStations,
          },
          chunks,
        });
        created.push(s);
      }
      if (edited) {
        const entry: SavedRoute = { id: `r${Date.now().toString(36)}`, name: `${route[0].name} → ${route[route.length - 1].name} (${route.length}지점)`, stations: route, savedAt: new Date().toISOString() };
        const list = [entry, ...saved.filter((r) => !sameRoute(r.stations, route))].slice(0, 5);
        writeLocal(KEYS.templates, list);
        setSaved(list);
      }
      reset();
      if (created.length > 1) showBanner({ kind: 'info', text: `${created.length}막으로 나눠 세트 ${created.length}개를 만들었어요. 1막부터 걸으세요.` });
      navigate(`/set/${created[0].id}/cards`);
    } finally {
      setBusy(false);
    }
  };

  if (!draft.chunks.length) {
    return (
      <div>
        <Steps at={3} />
        <Empty title="놓을 청크가 없어요" body="자료를 먼저 분해해야 지점에 배정할 수 있어요." action={<Link to="/new" className="btn btn-primary no-underline">자료 입력으로</Link>} />
      </div>
    );
  }

  return (
    <div>
      <Steps at={3} />
      <PageTitle title="지점 배정" kicker={`3단계 · 청크 ${draft.chunks.length}개를 놓을 경로`}>
        눈 감고도 걸을 수 있는 공간을 고르세요. 지점 순서가 곧 외우는 순서입니다. 끌어서 옮기거나 ↑↓로 순서를 바꾸세요.
      </PageTitle>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="radiogroup" aria-label="경로 템플릿">
        {TEMPLATES.map((t) => {
          const on = draft.templateId === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={`panel flex flex-col items-start gap-1 p-4 text-left transition hover:-translate-y-0.5 ${on ? 'ring-2 ring-pen' : ''}`}
              onClick={() => pickTemplate(t.id)}
              data-testid="template-card"
              data-template={t.id}
            >
              <span className="text-[17px] font-bold">{t.name}</span>
              <span className="text-[14px] text-sub">{t.stations.slice(0, 4).map((s) => s.name).join(' → ')} …</span>
              <span className="text-[13px] text-sub">{t.reason}</span>
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={draft.templateId === 'custom'}
          className={`panel flex flex-col items-start gap-1 border-dashed p-4 text-left transition hover:-translate-y-0.5 ${draft.templateId === 'custom' ? 'ring-2 ring-pen' : ''}`}
          onClick={() => update({ templateId: 'custom', stations: [] })}
          data-testid="template-card"
          data-template="custom"
        >
          <span className="text-[17px] font-bold">직접 입력</span>
          <span className="text-[14px] text-sub">우리 동네 산책길, 학교 복도처럼 나만 아는 경로</span>
        </button>
      </div>
      {saved.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[14px]">
          <span className="text-sub">최근 내 경로:</span>
          {saved.map((r) => (
            <button key={r.id} type="button" className="chip hover:border-pen" onClick={() => update({ templateId: 'custom', stations: r.stations.map((s) => ({ ...s })) })}>
              {r.name}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section aria-label="지점 목록">
          <h2 className="m-0 mb-2 text-[18px]">
            지점 {stations.length}개 <span className="text-[15px] font-normal text-sub">· 필요 {need}개</span>
          </h2>
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {stations.map((s, i) => (
              <StationRow
                key={`${i}-${s.id}`}
                s={s}
                i={i}
                total={stations.length}
                errors={rowErrors(i)}
                drag={handlers(i)}
                over={over === i}
                onChange={(patch) => setStations(stations.map((x, k) => (k === i ? { ...x, ...patch } : x)))}
                onMove={(to) => setStations(move(stations, i, to))}
                onDelete={() => setStations(stations.filter((_, k) => k !== i))}
              />
            ))}
          </ol>
          <button type="button" className="btn mt-2" onClick={() => setStations([...stations, { id: '', order: 0, name: '' }])} data-testid="add-station">
            + 지점 추가
          </button>
        </section>
        <aside className="panel h-fit p-4" aria-label="배정 미리보기">
          <h2 className="m-0 mb-2 text-[18px]">배정 미리보기</h2>
          {acts.map((idxs, a) => {
            const offset = distinct ? acts.slice(0, a).reduce((n, x) => n + x.length, 0) : 0;
            return (
              <div key={a} className="mb-3">
                {acts.length > 1 && <p className="m-0 mb-1 text-[14px] font-bold text-pen">{a + 1}막</p>}
                <ol className="m-0 flex list-none flex-col gap-1 p-0 text-[14px]">
                  {idxs.map((ci, k) => (
                    <li key={ci} className="flex gap-2">
                      <span className="w-6 shrink-0 text-right font-bold tabular-nums">{k + 1}</span>
                      <span className={`w-28 shrink-0 truncate ${stations[offset + k]?.name ? '' : 'text-hot'}`}>{stations[offset + k]?.name || '(지점 없음)'}</span>
                      <span className="min-w-0 truncate text-sub">{draft.chunks[ci].answer}</span>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </aside>
      </div>

      <div className="sticky bottom-[64px] z-10 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 p-3 backdrop-blur md:bottom-4">
        <Link to="/new/chunks" className="btn btn-ghost no-underline">
          ← 청크 고치기
        </Link>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {reason && (
            <span className="text-[14px] text-hot" data-testid="palace-reason" role="status">
              {reason}
            </span>
          )}
          <button type="button" className="btn btn-primary btn-lg" disabled={!!reason || busy} onClick={() => void create()} data-testid="create-set">
            {busy ? '만드는 중…' : acts.length > 1 ? `${acts.length}막 세트 만들기 →` : '장면 만들기 →'}
          </button>
        </div>
      </div>
    </div>
  );
}
