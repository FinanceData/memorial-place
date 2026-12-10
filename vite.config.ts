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
  const siteUrl = process.env.SITE_URL ?? '';
  return {
    base,
    plugins: [
      react(),
      ...(single ? [viteSingleFile({ removeViteModuleLoader: true })] : []),
      {
        name: 'locipass-site-url',
        transformIndexHtml: (html: string) => html.replaceAll('__SITE_URL__', siteUrl),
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
