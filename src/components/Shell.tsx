import { NavLink, Link, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAppStore } from '../store/useAppStore';
import { BannerBar } from './ui';

const LOGO = '로키패스';

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-extrabold text-ink no-underline" aria-label="로키패스 홈">
      <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
        <rect x="2" y="2" width="36" height="36" rx="10" fill="rgb(var(--pen))" />
        <path d="M11 29 V15 l9 -6 l9 6 V29 Z" fill="#fff" />
        <rect x="17" y="20" width="6" height="9" rx="1" fill="rgb(var(--hl))" />
      </svg>
      <span className="text-[19px] leading-none">
        {LOGO}
        <span className="ml-1 hidden text-[12px] font-semibold text-sub lg:inline">LociPass</span>
      </span>
    </Link>
  );
}

export function useNavItems() {
  const last = useAppStore((s) => s.lastSetId) || 'demo-osi7';
  return [
    { to: '/', label: '홈', icon: '⌂', end: true },
    { to: `/set/${last}/walk`, label: '걷기', icon: '👣', match: '/walk' },
    { to: `/set/${last}/quiz`, label: '퀴즈', icon: '❓', match: '/quiz' },
    { to: `/set/${last}/plan`, label: '일정', icon: '📅', match: '/plan' },
    { to: '/settings', label: '설정', icon: '⚙', end: true },
  ];
}

function isActive(pathname: string, item: { to: string; match?: string; end?: boolean }) {
  if (item.match) return pathname.endsWith(item.match);
  return item.end ? pathname === item.to : pathname.startsWith(item.to);
}

export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const items = useNavItems();
  const index = useAppStore((s) => s.index);
  const reduced = useAppStore((s) => s.settings.reducedMotion);
  return (
    <div className={`min-h-screen ${reduced ? 'reduce-motion' : ''}`}>
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }} className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-card focus:p-2">
        본문으로 건너뛰기
      </a>
      {/* 모바일 상단 바 */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-paper/90 px-4 py-2.5 backdrop-blur md:hidden">
        <Logo />
        <Link to="/manual" className="chip no-underline">
          사용설명서
        </Link>
      </div>
      <div className="md:grid md:grid-cols-[232px_minmax(0,1fr)]">
        {/* 데스크톱 사이드바 */}
        <aside className="sticky top-0 hidden h-screen flex-col gap-6 border-r border-line bg-paper px-4 py-5 md:flex" aria-label="사이드바" data-testid="sidebar">
          <Logo />
          <nav className="flex flex-col gap-1" aria-label="주 메뉴">
            {items.map((it) => (
              <NavLink key={it.label} to={it.to} className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 font-semibold no-underline ${isActive(pathname, it) ? 'bg-pen text-[rgb(var(--penink))]' : 'text-ink hover:bg-ink/5'}`}>
                <span aria-hidden="true" className="w-5 text-center">
                  {it.icon}
                </span>
                {it.label}
              </NavLink>
            ))}
            <NavLink to="/manual" className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 font-semibold no-underline ${pathname === '/manual' ? 'bg-pen text-[rgb(var(--penink))]' : 'text-ink hover:bg-ink/5'}`}>
              <span aria-hidden="true" className="w-5 text-center">
                📘
              </span>
              사용설명서
            </NavLink>
          </nav>
          {index.filter((i) => !i.builtIn).length > 0 && (
            <div>
              <div className="mb-2 px-3 text-[13px] font-semibold text-sub">내 세트</div>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {index
                  .filter((i) => !i.builtIn)
                  .slice(0, 6)
                  .map((i) => (
                    <li key={i.id}>
                      <Link to={`/set/${i.id}/cards`} className="block truncate rounded-lg px-3 py-1.5 text-[14px] text-ink no-underline hover:bg-ink/5">
                        {i.title}
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          )}
          <Link to="/new" className="btn btn-primary mt-auto no-underline">
            + 내 자료로 만들기
          </Link>
        </aside>
        <main id="main" tabIndex={-1} className="outline-none mx-auto w-full max-w-[1100px] px-4 pb-32 pt-5 md:px-8 md:pb-12 md:pt-8">
          <BannerBar />
          {children}
        </main>
      </div>
      {/* 모바일 하단 고정 탭 */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-paper/95 backdrop-blur md:hidden" aria-label="하단 탭" data-testid="bottom-tabs">
        {items.map((it) => (
          <NavLink key={it.label} to={it.to} className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[12px] font-semibold no-underline ${isActive(pathname, it) ? 'text-pen' : 'text-sub'}`}>
            <span aria-hidden="true" className="text-[18px] leading-none">
              {it.icon}
            </span>
            {it.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
