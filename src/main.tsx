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
if (__ROUTER__ === 'hash') {
  const h = location.hash.replace(/^#/, '');
  if (h && !h.startsWith('/')) {
    const demo = /^(osi|finance|history)(?:-(walk|quiz|plan|cards))?$/.exec(h);
    const to = SHORT[h] ?? (demo ? `/set/demo-${demo[1] === 'osi' ? 'osi7' : demo[1] === 'finance' ? 'finance10' : 'history10'}/${demo[2] ?? 'cards'}` : '/');
    history.replaceState(null, '', `${location.pathname}${location.search}#${to}`);
  }
}

const root = document.getElementById('root')!;
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
