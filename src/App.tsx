import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { Shell } from './components/Shell';
import { Loading } from './components/ui';
import { useAppStore } from './store/useAppStore';
import { startScheduler, type DueInfo } from './lib/notify';
import Home from './routes/Home';
import NewSource from './routes/NewSource';
import NewChunks from './routes/NewChunks';
import NewPalace from './routes/NewPalace';
import Cards from './routes/Cards';
import Walk from './routes/Walk';
import Quiz from './routes/Quiz';
import WrongRoom from './routes/WrongRoom';
import Plan from './routes/Plan';
import Settings from './routes/Settings';
import NotFound from './routes/NotFound';

const Manual = lazy(() => import('./routes/Manual'));

function SetRoot() {
  const { id } = useParams();
  return <Navigate to={`/set/${id}/cards`} replace />;
}

/** 화면이 바뀌면 맨 위로, 제목도 화면 이름으로 */
function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    const name =
      pathname === '/' ? '' :
      pathname.startsWith('/new/chunks') ? '청크 확인' :
      pathname.startsWith('/new/palace') ? '지점 배정' :
      pathname.startsWith('/new') ? '내 자료로 만들기' :
      pathname.endsWith('/walk') ? '걷기' :
      pathname.endsWith('/quiz') ? '퀴즈' :
      pathname.endsWith('/wrong') ? '오답방' :
      pathname.endsWith('/plan') ? '일정' :
      pathname.endsWith('/cards') ? '장면 카드' :
      pathname.startsWith('/settings') ? '설정' :
      pathname.startsWith('/manual') ? '사용설명서' : '';
    document.title = name ? `${name} · 로키패스` : '로키패스 — 기억의 궁전 자격증 암기 트레이너';
  }, [pathname]);
  return null;
}

/** 알림 켜기 상태일 때, 탭이 열려 있는 동안 복습 시각에 알린다 */
function Notifier() {
  const notify = useAppStore((s) => s.settings.notify);
  const ready = useAppStore((s) => s.ready);
  useEffect(() => {
    if (!notify || !ready) return;
    const getDue = (): DueInfo[] => {
      const out: DueInfo[] = [];
      for (const set of Object.values(useAppStore.getState().sets)) {
        for (const p of set.plan ?? []) if (!p.doneAt) out.push({ id: `${set.id}:${p.id}`, dueAt: p.dueAt, count: p.chunkIds.length });
      }
      return out;
    };
    void useAppStore.getState().loadAll();
    return startScheduler(getDue, (d) => useAppStore.getState().showBanner({ kind: 'info', text: `복습 시각이에요 — 인출할 방 ${d.count}개. 5분만 걸어 보세요.` }));
  }, [notify, ready]);
  return null;
}

function Routed({ children }: { children?: ReactNode }) {
  return (
    <Shell>
      <RouteEffects />
      <Notifier />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/new" element={<NewSource />} />
          <Route path="/new/chunks" element={<NewChunks />} />
          <Route path="/new/palace" element={<NewPalace />} />
          <Route path="/set/:id" element={<SetRoot />} />
          <Route path="/set/:id/cards" element={<Cards />} />
          <Route path="/set/:id/walk" element={<Walk />} />
          <Route path="/set/:id/quiz" element={<Quiz />} />
          <Route path="/set/:id/wrong" element={<WrongRoom />} />
          <Route path="/set/:id/plan" element={<Plan />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/manual" element={<Manual />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      {children}
    </Shell>
  );
}

export default function App() {
  const init = useAppStore((s) => s.init);
  useEffect(() => {
    void init();
  }, [init]);
  if (__ROUTER__ === 'hash') {
    return (
      <HashRouter>
        <Routed />
      </HashRouter>
    );
  }
  const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || undefined;
  return (
    <BrowserRouter basename={basename}>
      <Routed />
    </BrowserRouter>
  );
}
