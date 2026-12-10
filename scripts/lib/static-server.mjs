// 의존성 없는 정적 서버: dist(앱) + 추가 폴더(녹화 무대 등)를 같은 출처로 내보내고, 확장자 없는 경로는 index.html로 돌린다(SPA 폴백).
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json',
  '.ics': 'text/calendar; charset=utf-8', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.woff2': 'font/woff2',
};

/** roots: [{ prefix: '/', dir: 'dist' }, { prefix: '/stage/', dir: 'video/stage' }] */
export function startStatic(roots, port = 0) {
  const mounts = roots.map((r) => ({ prefix: r.prefix, dir: resolve(r.dir) }));
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    let pathname = decodeURIComponent(url.pathname);
    const mount = [...mounts].sort((a, b) => b.prefix.length - a.prefix.length).find((m) => pathname.startsWith(m.prefix)) ?? mounts[0];
    const rel = normalize(pathname.slice(mount.prefix.length)).replace(/^([/\\])+/, '');
    let file = join(mount.dir, rel);
    if (!file.startsWith(mount.dir)) {
      res.writeHead(403).end();
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) {
      if (extname(pathname)) {
        res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
        return;
      }
      file = join(mount.dir, 'index.html');
    }
    const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).pipe(res);
  });
  return new Promise((ok) => {
    server.listen(port, '127.0.0.1', () => {
      const { port: p } = server.address();
      ok({ url: `http://127.0.0.1:${p}`, close: () => new Promise((r) => server.close(r)) });
    });
  });
}
