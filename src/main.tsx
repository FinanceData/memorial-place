import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

/**
 * 해시 라우팅(파일·Claude 사이트 배포)에서 "…#manual" 같은 짧은 주소를 "#/manual"로 바꾼다.
 * Claude 사이트는 "#이름" 형태의 해시만 주소창과 주고받으므로 제출용 링크를 "…#manual"로 쓸 수 있다.
 * (settings는 Claude가 예약한 이름이라 설정 화면의 짧은 주소는 #prefs를 쓴다.)
 */
const SHORT: Record<string, string> = { manual: '/manual', prefs: '/settings', new: '/new', home: '/' };
const DEMO: Record<string, string> = { osi: 'demo-osi7', finance: 'demo-finance10', history: 'demo-history10' };

/** "#manual" → "/manual", "#osi-walk" → "/set/demo-osi7/walk". 짧은 이름이 아니면 null */
function shortHashTarget(hash: string): string | null {
  const h = hash.replace(/^#/, '');
  if (!h || h.startsWith('/')) return null;
  const demo = /^(osi|finance|history)(?:-(walk|quiz|plan|cards|wrong))?$/.exec(h);
  return SHORT[h] ?? (demo ? `/set/${DEMO[demo[1]]}/${demo[2] ?? 'cards'}` : '/');
}

if (__ROUTER__ === 'hash') {
  const first = shortHashTarget(location.hash);
  if (first) history.replaceState(null, '', `${location.pathname}${location.search}#${first}`);
  // 바깥 주소창에서 짧은 해시가 다시 들어오면(뒤로 가기·링크) 해당 화면으로 옮긴다
  window.addEventListener('hashchange', () => {
    const to = shortHashTarget(location.hash);
    if (to) location.replace(`#${to}`);
  });
}

const root = document.getElementById('root')!;
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
