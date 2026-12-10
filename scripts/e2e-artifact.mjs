// Claude 사이트 판 브라우저 테스트: dist-artifact/index.html과 사용설명서 파일을 배포본과 같은 배치(PPTX·자막 파일 제외)로
// 띄우고, 같은 E2E를 해시 주소로 돌린다. Claude 내려받기 기능은 tests/e2e/artifact.spec.ts의 대역이 맡는다.
// 사용: npm run e2e:artifact   (build:artifact를 먼저 돌린다)
import { spawn } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startStatic } from './lib/static-server.mjs';

const dir = mkdtempSync(join(tmpdir(), 'locipass-artifact-'));
copyFileSync('dist-artifact/index.html', join(dir, 'index.html'));
copyFileSync('public/favicon.svg', join(dir, 'favicon.svg'));
cpSync('public/manual', join(dir, 'manual'), { recursive: true, filter: (src) => !/\.(pptx|vtt)$/.test(src) });

const srv = await startStatic([{ prefix: '/', dir }]);
// 같은 프로세스의 정적 서버가 응답할 수 있게 비동기로 띄운다
const code = await new Promise((done) => {
  const child = spawn('npx', ['playwright', 'test', '--trace', 'off', ...process.argv.slice(2)], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, E2E_BASE_URL: srv.url, E2E_HASH: '1', E2E_ARTIFACT: '1' },
  });
  child.on('exit', (c) => done(c ?? 1));
});
await srv.close();
rmSync(dir, { recursive: true, force: true });
process.exit(code);
