import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * 빌드 모드
 * - (기본) production : 일반 정적 호스팅(Vercel·Cloudflare·Netlify). BrowserRouter, base "/"
 * - pages             : GitHub Pages. BrowserRouter, base "/<repo>/" (VITE_BASE로 변경)
 * - file              : ZIP 제출용. HashRouter + 단일 HTML(file:// 에서 동작)
 * - artifact          : Claude 아티팩트(Claude 사이트)용. HashRouter + 단일 HTML
 */
export default defineConfig(({ mode }) => {
  const single = mode === 'file' || mode === 'artifact';
  const router = single ? 'hash' : 'browser';
  const host = mode === 'artifact' ? 'artifact' : mode === 'file' ? 'file' : 'web';
  const base = mode === 'pages' ? process.env.VITE_BASE ?? '/memorial-place/' : single ? './' : '/';
  // 배포 주소: SITE_URL 환경 변수, 없으면 Claude 사이트 판은 scripts/site.json의 주소
  const siteUrl = process.env.SITE_URL ?? (mode === 'artifact' ? (JSON.parse(readFileSync('scripts/site.json', 'utf8')) as { url: string }).url : '');
  return {
    base,
    plugins: [
      react(),
      ...(single ? [viteSingleFile({ removeViteModuleLoader: true })] : []),
      {
        // 링크 미리보기(og:*) 주소. SITE_URL이 없으면 og:url을 빼고 og:image는 상대 경로로 둔다.
        // Claude 아티팩트는 미리보기를 claude.ai가 만들므로 og:image를 넣지 않는다.
        name: 'locipass-site-url',
        transformIndexHtml: (html: string) => {
          const site = siteUrl && host !== 'artifact' ? siteUrl.replace(/\/?$/, '/') : siteUrl;
          let out = html.replace('__SITE_URL__og.png', site && host !== 'artifact' ? `${site}og.png` : `${base}og.png`);
          if (host === 'artifact') out = out.replace(/\n\s*<meta property="og:image"[^>]*>/, '');
          if (!site) out = out.replace(/\n\s*<meta property="og:url"[^>]*>/, '');
          return out.replaceAll('__SITE_URL__', site);
        },
      },
    ],
    define: {
      __ROUTER__: JSON.stringify(router),
      __HOST__: JSON.stringify(host),
      __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    },
    build: {
      outDir: mode === 'file' ? 'dist-file' : mode === 'artifact' ? 'dist-artifact' : 'dist',
      copyPublicDir: mode !== 'artifact',
      chunkSizeWarningLimit: 900,
    },
    test: {
      include: ['tests/unit/**/*.spec.ts'],
      environment: 'node',
    },
  };
});
