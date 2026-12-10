import { NavLink } from 'react-router-dom';
import type { PalaceSet } from '../types';
import { wrongRoomIds } from '../lib/progress';
import { dDayLabel } from '../lib/time';

/** 세트 화면 공통 머리말 + 탭(카드·걷기·퀴즈·오답방·일정) */
export function SetHeader({ set }: { set: PalaceSet }) {
  const wrong = wrongRoomIds(set).length;
  const tabs = [
    { to: `/set/${set.id}/cards`, label: '장면 카드' },
    { to: `/set/${set.id}/walk`, label: '걷기' },
    { to: `/set/${set.id}/quiz`, label: '콕 집어 퀴즈' },
    { to: `/set/${set.id}/wrong`, label: `오답방${wrong ? ` ${wrong}` : ''}` },
    { to: `/set/${set.id}/plan`, label: '일정' },
  ];
  return (
    <header className="mb-5">
      <div className="mb-1 flex flex-wrap items-center gap-2 text-[13px] font-semibold text-sub">
        {set.builtIn && <span className="chip border-pen/30 text-pen">데모</span>}
        <span>{set.exam}</span>
        {set.examDate && <span className="chip border-hot/30 text-hot">{dDayLabel(set.examDate, new Date())}</span>}
      </div>
      <h1 className="m-0 text-[clamp(24px,3.6vw,34px)] font-extrabold tracking-tight">{set.title}</h1>
      <p className="m-0 mt-1 text-[15px] text-sub">
        {set.palace.name} · 방 {set.chunks.length}개
      </p>
      <nav className="scroll-x mt-4 flex gap-1.5 pb-1" aria-label="세트 메뉴">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => `whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[14px] font-semibold no-underline ${isActive ? 'border-ink bg-ink text-paper' : 'border-line bg-card text-ink hover:border-ink/40'}`}>
            {t.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
