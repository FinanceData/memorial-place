// 파일 제출용 오프라인 판 브라우저 테스트: release/locipass.zip 을 풀어 index.html 을 파일(file://)로 열고
// 같은 E2E 전체를 돌린다. release/locipass.html(HTML 한 파일 판)과 ZIP 안에서 바로 연 경우는 tests/e2e/offline.spec.ts 가 맡는다.
// 사용: npm run e2e:offline   (release/ 의 파일을 그대로 검사한다. 새로 만들려면 npm run package:offline 먼저)
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

for (const f of ['release/locipass.zip', 'release/locipass.html']) {
  if (!existsSync(f)) {
    console.error(`${f} 이 없습니다. npm run package:offline 을 먼저 돌리세요.`);
    process.exit(1);
  }
}

const dir = mkdtempSync(join(tmpdir(), 'locipass-offline-'));
// 표준 ZIP 구현(파이썬 zipfile)으로 풀어, 받는 사람이 푸는 것과 같은 폴더를 만든다
execFileSync('python3', ['-I', '-c', 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', 'release/locipass.zip', join(dir, 'zip')]);
mkdirSync(join(dir, 'single'));
copyFileSync('release/locipass.html', join(dir, 'single', 'locipass.html'));
mkdirSync(join(dir, 'lone'));
copyFileSync(join(dir, 'zip', 'locipass', 'index.html'), join(dir, 'lone', 'index.html'));

const folderUrl = pathToFileURL(join(dir, 'zip', 'locipass', 'index.html')).href;
const code = await new Promise((done) => {
  const child = spawn('npx', ['playwright', 'test', '--trace', 'off', ...process.argv.slice(2)], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      E2E_BASE_URL: folderUrl,
      E2E_FILE_URL: folderUrl,
      E2E_HASH: '1',
      E2E_SINGLE_URL: pathToFileURL(join(dir, 'single', 'locipass.html')).href,
      E2E_LONE_URL: pathToFileURL(join(dir, 'lone', 'index.html')).href,
    },
  });
  child.on('exit', (c) => done(c ?? 1));
});
rmSync(dir, { recursive: true, force: true });
process.exit(code);
