import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { useSet } from '../components/useSet';
import { SetHeader } from '../components/SetHeader';
import { ErrorState, Loading, Why } from '../components/ui';
import { computeDueTimes, sortPlan } from '../lib/schedule';
import { buildIcs, icsFileName } from '../lib/ics';
import { saveFile, saveNotice } from '../lib/download';
import { useDownloadsAvailable } from '../lib/useDownloads';
import { NOTIFY_LIMIT_TEXT, notifyPermission, requestNotify } from '../lib/notify';
import { dDay, dDayLabel, formatKstDate, formatKstTime, isYmd, kstYmd, relativeFromNow } from '../lib/time';
import { setStats } from '../lib/progress';

export default function Plan() {
  const { id } = useParams();
  const { set, status } = useSet(id);
  const setExamDate = useAppStore((s) => s.setExamDate);
  const ensurePlan = useAppStore((s) => s.ensurePlan);
  const toggleSession = useAppStore((s) => s.toggleSession);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const showBanner = useAppStore((s) => s.showBanner);
  const canSave = useDownloadsAvailable();
  const [dateInput, setDateInput] = useState<string | null>(null);
  const [perm, setPerm] = useState(notifyPermission());

  if (status === 'loading') return <Loading />;
  if (!set) return <ErrorState text="세트를 찾을 수 없습니다." />;

  const now = new Date();
  const plan = sortPlan(set.plan ?? []);
  const stats = setStats(set);
  const date = dateInput ?? set.examDate ?? '';
  const first = plan.find((p) => p.index === 1);
  const compression = set.examDate && first ? computeDueTimes(new Date(first.dueAt).getTime() - 10 * 60 * 1000, set.examDate) : null;

  const applyDate = async (v: string) => {
    setDateInput(v);
    if (!v) {
      await setExamDate(set.id, undefined);
      return;
    }
    if (!isYmd(v)) return;
    await setExamDate(set.id, v);
  };

  const download = async () => {
    const latest = useAppStore.getState().sets[set.id] ?? set;
    if (!latest.plan?.length) return;
    const ics = buildIcs(latest, latest.plan, new Date());
    const r = await saveFile(icsFileName(latest.id, new Date()), ics, 'text/calendar;charset=utf-8');
    if (r === 'saved') showBanner({ kind: 'success', text: '캘린더 파일(.ics)을 내려받았어요. 휴대폰·구글 캘린더에서 열면 복습 시각마다 알림이 옵니다.' });
    else {
      const notice = saveNotice(r, '캘린더 파일');
      if (notice) showBanner(notice);
    }
  };

  const turnOnNotify = async () => {
    const p = await requestNotify();
    setPerm(p);
    if (p === 'granted') {
      updateSettings({ notify: true });
      showBanner({ kind: 'success', text: '알림을 켰어요. 이 탭이 열려 있는 동안 복습 시각에 알려 드립니다.' });
    } else if (p === 'denied') {
      updateSettings({ notify: false });
      showBanner({ kind: 'warn', text: '알림 권한이 거부되었어요. 앱 안의 배지와 일정 목록, .ics 캘린더는 그대로 동작합니다.' });
    } else if (p === 'unsupported') {
      showBanner({ kind: 'warn', text: '이 브라우저(또는 화면)에서는 알림을 쓸 수 없어요. .ics 캘린더를 내보내 주세요.' });
    }
  };

  return (
    <div>
      <SetHeader set={set} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="flex flex-col gap-4">
          <div className="panel flex flex-col gap-3 p-5">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1">
                <label className="label" htmlFor="exam-date">
                  시험일
                </label>
                <input id="exam-date" type="date" className="field" value={date} min={kstYmd(now)} onChange={(e) => void applyDate(e.target.value)} data-testid="exam-date" />
              </div>
              {set.examDate && (
                <div className="pb-1 text-[28px] font-extrabold text-hot" data-testid="dday">
                  {dDayLabel(set.examDate, now)}
                </div>
              )}
            </div>
            <p className="m-0 text-[14px] text-sub">
              10분 → 1일 → 3일 → 7일 → 6주 간격으로 다시 걷게 예약합니다. 시험일을 넣으면 마지막 복습이 <b>시험 전날 21:00</b>을 넘지 않게 압축해요.
            </p>
            {compression?.compressed && set.examDate && (
              <p className="m-0 rounded-xl bg-hl/25 px-3 py-2 text-[14px]">
                시험까지 {dDay(set.examDate, now)}일이라 {compression.mode === 'compressed' ? '넘치는 간격을 시험 전날 21:00까지 비례 압축했어요.' : compression.mode === 'examDay' ? '시간이 빠듯해 시험 당일 21:00까지로 압축했어요.' : '남은 시간이 너무 짧아 10분 간격으로 몰아서 잡았어요.'}
              </p>
            )}
            {!plan.length && (
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn btn-primary" onClick={() => ensurePlan(set.id)} data-testid="make-plan">
                  지금부터 복습 일정 만들기
                </button>
                <span className="text-[14px] text-sub">또는 걷기를 한 번 끝내면 자동으로 만들어집니다.</span>
              </div>
            )}
          </div>

          {plan.length > 0 && (
            <ol className="m-0 flex list-none flex-col gap-2 p-0" data-testid="plan-list" aria-label="복습 일정">
              {plan.map((p) => {
                const t = new Date(p.dueAt).getTime();
                const state = p.doneAt ? 'done' : t <= now.getTime() ? 'due' : kstYmd(p.dueAt) === kstYmd(now) ? 'today' : 'later';
                return (
                  <li key={p.id} className={`panel grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-3 p-3 ${state === 'due' ? 'border-hot/50' : ''}`} data-testid="plan-session">
                    <div className="text-right leading-tight">
                      <div className="text-[22px] font-extrabold tabular-nums">{formatKstTime(p.dueAt)}</div>
                      <div className="whitespace-nowrap text-[12px] text-sub">{formatKstDate(p.dueAt).slice(5)}</div>
                    </div>
                    <div>
                      <div className="text-[15px] font-bold">
                        {p.index}회차 · {p.label}
                      </div>
                      <div className="text-[13px] text-sub">
                        방 {p.chunkIds.length}개 · {p.doneAt ? '완료' : state === 'due' ? '지금 할 차례' : relativeFromNow(p.dueAt, now)}
                      </div>
                    </div>
                    <button className={`btn min-h-[40px] px-3 text-[14px] ${p.doneAt ? 'btn-ok' : ''}`} onClick={() => toggleSession(set.id, p.id)} aria-pressed={!!p.doneAt} aria-label={`${p.index}회차 ${p.doneAt ? '완료 취소' : '완료 표시'}`}>
                      {p.doneAt ? '✓ 완료' : '완료'}
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <aside className="flex flex-col gap-4">
          <div className="panel flex flex-col gap-3 p-5">
            <h2 className="m-0 text-[18px] font-extrabold">캘린더로 내보내기</h2>
            <p className="m-0 text-[14px] text-sub">.ics 파일을 휴대폰·구글·애플 캘린더에서 열면 회차마다 30분 일정과 10분 전 알림이 들어갑니다(시간대: 한국 표준시).</p>
            <button className="btn btn-primary btn-lg" disabled={!plan.length || canSave === false} onClick={download} data-testid="ics-download">
              📅 캘린더(.ics) 내려받기
            </button>
            {canSave === false && (
              <p className="m-0 text-[14px] text-sub" data-testid="ics-off">
                이 화면에서는 파일을 내려받을 수 없어요. 서비스 주소를 브라우저에서 직접 열면 .ics를 받을 수 있고, 위 일정과 앱 안 알림은 그대로 동작합니다.
              </p>
            )}
          </div>
          <div className="panel flex flex-col gap-3 p-5">
            <h2 className="m-0 text-[18px] font-extrabold">복습 알림</h2>
            <p className="m-0 rounded-xl bg-ink/5 px-3 py-2 text-[14px]" data-testid="notify-limit">
              {NOTIFY_LIMIT_TEXT}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn" onClick={turnOnNotify} disabled={perm === 'granted' && settings.notify}>
                {perm === 'granted' && settings.notify ? '🔔 알림 켜짐' : '🔔 알림 켜기'}
              </button>
              <span className="text-[13px] text-sub">{perm === 'denied' ? '브라우저에서 알림이 차단되어 있어요.' : perm === 'unsupported' ? '이 화면에서는 알림을 지원하지 않아요.' : ''}</span>
            </div>
          </div>
          <div className="panel grid grid-cols-2 gap-3 p-5" data-testid="stats">
            <Stat label="인출 성공률" value={`${Math.round(stats.rate * 100)}%`} sub={`${stats.correct}/${stats.attempts}회`} />
            <Stat label="연속 인출" value={`${stats.streaks}번`} sub="같은 방 3연속 정답" />
            <Stat label="오답 잔량" value={`${stats.wrongLeft}개`} sub={<Link to={`/set/${set.id}/wrong`}>오답방 →</Link>} />
            <Stat label="D-day 진행" value={`${stats.planDone}/${stats.planTotal}`} sub="완료한 복습 회차" />
            <div className="col-span-2">
              <Why>효과는 카드를 만든 수가 아니라 ‘다시 걸은 횟수’에서 나옵니다. 막스플랑크 연구는 하루 30분×6주 훈련으로 단어 기억이 26개→62개로 늘고 4개월 뒤에도 유지됐다고 보고했습니다(Dresler et al., 2017).</Why>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: React.ReactNode }) {
  return (
    <div>
      <div className="text-[13px] font-semibold text-sub">{label}</div>
      <div className="text-[24px] font-extrabold tabular-nums">{value}</div>
      <div className="text-[12px] text-sub">{sub}</div>
    </div>
  );
}
