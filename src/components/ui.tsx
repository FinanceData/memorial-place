import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';

export function ProgressBar({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <div className="w-full" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label ?? '진행률'} data-testid="progress">
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink/10">
        <div className="h-full rounded-full bg-pen transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Dots({ value, max = 3 }: { value: number; max?: number }) {
  return (
    <span className="inline-flex gap-1" aria-label={`${max}번 중 ${value}번 연속 정답`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < value ? 'bg-ok' : 'bg-ink/15'}`} />
      ))}
    </span>
  );
}

export function BannerBar() {
  const banner = useAppStore((s) => s.banner);
  const showBanner = useAppStore((s) => s.showBanner);
  if (!banner) return null;
  const tone = {
    info: 'border-pen/30 bg-pen/10',
    warn: 'border-hl bg-hl/30',
    error: 'border-hot/40 bg-hot/10',
    success: 'border-ok/40 bg-ok/10',
  }[banner.kind];
  return (
    <div role={banner.kind === 'error' ? 'alert' : 'status'} data-testid="banner" className={`rise mb-4 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-[15px] ${tone}`}>
      <p className="m-0 flex-1 min-w-[12rem]">{banner.text}</p>
      {banner.action &&
        (banner.action.to ? (
          <Link className="btn" to={banner.action.to} onClick={() => showBanner(null)}>
            {banner.action.label}
          </Link>
        ) : (
          <button
            className="btn"
            onClick={() => {
              banner.action?.run?.();
              showBanner(null);
            }}
          >
            {banner.action.label}
          </button>
        ))}
      <button className="btn btn-ghost min-h-[36px] px-2" aria-label="알림 닫기" onClick={() => showBanner(null)}>
        ✕
      </button>
    </div>
  );
}

/** 파괴적 동작: 확인 문구를 직접 입력해야 실행된다 */
export function ConfirmModal({ open, title, body, phrase, confirmLabel, onConfirm, onClose }: { open: boolean; title: string; body: ReactNode; phrase: string; confirmLabel: string; onConfirm: () => void; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      setTyped('');
      setTimeout(() => ref.current?.focus(), 30);
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="panel pop w-full max-w-md p-5">
        <h2 id="confirm-title" className="m-0 text-xl font-extrabold">
          {title}
        </h2>
        <div className="mt-2 text-[15px] text-sub">{body}</div>
        <label className="label mt-4" htmlFor="confirm-input">
          확인하려면 <b className="hl">{phrase}</b> 를 입력하세요
        </label>
        <input id="confirm-input" ref={ref} className="field" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn" onClick={onClose}>
            취소
          </button>
          <button className="btn btn-hot" disabled={typed.trim() !== phrase} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="panel rise flex flex-col items-start gap-3 p-6" data-testid="empty">
      <h2 className="m-0 text-xl font-extrabold">{title}</h2>
      {body && <div className="text-[15px] text-sub">{body}</div>}
      {action}
    </div>
  );
}

export function Loading({ label = '불러오는 중…' }: { label?: string }) {
  return (
    <div className="grid gap-3" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-24 animate-pulse rounded-2xl bg-ink/5" />
      ))}
    </div>
  );
}

export function ErrorState({ text, retry }: { text: string; retry?: () => void }) {
  return (
    <div className="panel flex flex-col items-start gap-3 border-hot/40 p-6" role="alert">
      <h2 className="m-0 text-xl font-extrabold">문제가 생겼어요</h2>
      <p className="m-0 text-sub">{text}</p>
      <div className="flex gap-2">
        {retry && (
          <button className="btn" onClick={retry}>
            다시 시도
          </button>
        )}
        <Link className="btn btn-primary" to="/">
          홈으로
        </Link>
      </div>
    </div>
  );
}

/** "왜 이렇게 만들었나" 근거 툴팁 */
export function Why({ children, label = '왜 이렇게 만들었나' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-block">
      <button type="button" className="chip cursor-help hover:text-ink" aria-expanded={open} onClick={() => setOpen((v) => !v)} onBlur={() => setOpen(false)}>
        ⓘ {label}
      </button>
      {open && (
        <span role="tooltip" className="pop absolute left-0 top-full z-30 mt-2 block w-72 rounded-xl border border-line bg-card p-3 text-[13px] leading-relaxed text-ink shadow-card">
          {children}
        </span>
      )}
    </span>
  );
}

export function PageTitle({ kicker, title, children }: { kicker?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5">
      {kicker && <div className="mb-1 text-sm font-semibold text-sub">{kicker}</div>}
      <h1 className="m-0 text-[clamp(26px,4vw,36px)] font-extrabold tracking-tight">{title}</h1>
      {children && <div className="mt-2 text-[15px] text-sub">{children}</div>}
    </header>
  );
}
