// 배포 후 필수 검증 5종(명세 "배포 후 필수 검증") + /manual 직접 접근 + 내려받기 파일 확인
//
// 사용:
//   npm run verify:deploy                          → scripts/site.json의 url
//   npm run verify:deploy -- https://example.app/  → 그 주소
//   npm run verify:deploy -- --local               → dist/를 내장 정적 서버로 띄워 같은 검사(배포 전 점검)
// 옵션:
//   --hash   해시 라우팅 배포(파일·Claude 사이트)로 보고 #manual·#osi-walk 같은 짧은 주소를 쓴다(claude.ai는 자동)
// 결과: 표준 출력 요약(마크다운 표) + docs/deploy/{desktop,mobile,walk}.png
//       실패가 하나라도 있으면 종료 코드 1. 참고(⚠️)는 실패로 세지 않는다.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { startStatic } from './lib/static-server.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const site = JSON.parse(readFileSync(new URL('./site.json', import.meta.url), 'utf8'));
const OUT = 'docs/deploy';
mkdirSync(OUT, { recursive: true });

let srv = null;
let url = args.find((a) => !a.startsWith('--')) ?? site.url;
if (flag('--local')) {
  srv = await startStatic([{ prefix: '/', dir: 'dist' }]);
  url = `${srv.url}/`;
}
const root = url.replace(/[#?].*$/, '');
const onClaude = /(^|\.)claude\.ai$/.test(new URL(root).hostname);
const hash = flag('--hash') || onClaude;
const base = root.endsWith('/') ? root : `${root}/`;
/** 화면 주소: 일반 배포는 경로(/manual), 해시 배포는 짧은 해시(#manual) */
const at = (route, short) => (hash ? `${root}#${short}` : new URL(route.replace(/^\//, ''), base).href);

const results = [];
const check = (name, state, detail = '') => {
  const mark = state === true ? '✅' : state === 'warn' ? '⚠️' : '❌';
  results.push({ name, mark, detail });
  console.log(`${mark} ${name}${detail ? ` — ${detail}` : ''}`);
};

// ── HTTP: 명세대로 curl을 쓴다(프록시 환경변수를 따름). curl이 없으면 fetch
//    --local의 정적 서버가 같은 프로세스에 있으므로 비동기로 불러야 한다(동기 호출은 서버를 멈춰 세운다)
const NULL = process.platform === 'win32' ? 'NUL' : '/dev/null';
const curl = async (argv) => (await promisify(execFile)('curl', argv, { encoding: 'utf8', maxBuffer: 50e6, timeout: 60_000 })).stdout;
async function head(u) {
  try {
    const run = async (method) => {
      const out = (await curl(['-sL', ...method, '-o', NULL, '-w', '%{http_code} %{content_type}', u])).trim();
      const i = out.indexOf(' ');
      return i < 0 ? [out, ''] : [out.slice(0, i), out.slice(i + 1)];
    };
    let [code, type] = await run(['-I']);
    if (code === '405' || code === '501') [code, type] = await run([]);
    return { status: Number(code), type };
  } catch (e) {
    if (e.code !== 'ENOENT') return { status: 0, type: '', error: String(e.message).split('\n')[0] };
    const r = await fetch(u, { method: 'HEAD', redirect: 'follow' });
    return { status: r.status, type: r.headers.get('content-type') ?? '' };
  }
}
async function getText(u) {
  try {
    return await curl(['-sL', u]);
  } catch (e) {
    if (e.code !== 'ENOENT') return '';
    return (await fetch(u, { redirect: 'follow' })).text();
  }
}

/** 앱이 iframe 안에 있어도(Claude 사이트) 찾는다: selector가 있는 첫 프레임 */
async function findIn(page, selector, timeout = 30_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    for (const f of page.frames()) {
      if (await f.locator(selector).count().catch(() => 0)) return f;
    }
    await page.waitForTimeout(300);
  }
  return null;
}
/** 콘솔 에러 수집(앱 프레임 것만 셀 수 있게 주소를 함께 남긴다) */
function watch(page) {
  const errs = [];
  page.on('console', (m) => m.type() === 'error' && errs.push({ text: m.text(), url: m.location()?.url ?? '' }));
  page.on('pageerror', (e) => errs.push({ text: e.message, url: '' }));
  return errs;
}
const appErrors = (errs, page, frame) => {
  if (!frame || frame === page.mainFrame()) return errs;
  const origin = new URL(frame.url()).origin;
  return errs.filter((e) => e.url.startsWith(origin));
};

const startedAt = new Date();
console.log(`검사 대상: ${root}${hash ? ' (해시 라우팅)' : ''}\n시각: ${startedAt.toISOString()}\n`);

// 1. curl -sI → 200, text/html
const h = await head(root);
check('1. HTTP 응답 200 · text/html', h.status === 200 && h.type.includes('text/html'), `${h.status} ${h.type}${h.error ? ` ${h.error}` : ''}`);

const browser = await chromium.launch();
const ctx = (extra = {}) => browser.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, colorScheme: 'light', ...extra });

// 2. 새 컨텍스트(쿠키 없음) → 데모 카드 3개 → OSI 데모 1클릭 진입 → 콘솔 에러 0
{
  const c = await ctx({ viewport: { width: 1280, height: 800 } });
  const page = await c.newPage();
  const errs = watch(page);
  const t0 = Date.now();
  await page.goto(root, { waitUntil: 'domcontentloaded' }).catch(() => null);
  const app = await findIn(page, '[data-testid="demo-card"]');
  const n = app ? await app.locator('[data-testid="demo-card"]').count() : 0;
  check('2-1. 첫 화면 데모 카드 3개', n === 3, app ? `${n}개, ${((Date.now() - t0) / 1000).toFixed(1)}초` : '앱이 열리지 않음(로그인 화면이면 공유 설정을 확인)');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/desktop.png` });
  if (app) {
    await app.locator('[data-testid="demo-card"]').first().click();
    const entered = await app.locator('[data-testid="scene-card"]').first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    const cards = await app.locator('[data-testid="scene-card"]').count();
    check('2-2. OSI 데모 1클릭 진입', entered && cards === 7, `장면 카드 ${cards}장`);
    await page.waitForTimeout(800);
  }
  const mine = appErrors(errs, page, app);
  check('2-3. 콘솔 에러 0건', mine.length === 0, mine.length ? mine.slice(0, 3).map((e) => e.text).join(' | ') : '0건');
  await c.close();
}

// 3. 모바일 390×844 걷기 1회 완주 + 스크린샷
{
  const c = await ctx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await c.newPage();
  await page.goto(root, { waitUntil: 'domcontentloaded' }).catch(() => null);
  await findIn(page, '[data-testid="demo-card"]');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/mobile.png` });
  await page.goto(at('/set/demo-osi7/walk', 'osi-walk'), { waitUntil: 'domcontentloaded' }).catch(() => null);
  const app = await findIn(page, '[data-testid="walk-reveal"]');
  let done = false;
  let steps = 0;
  if (app) {
    for (let i = 0; i < 20 && !(await app.getByTestId('walk-done').count()); i++) {
      await app.getByTestId('walk-reveal').click();
      await app.getByTestId('walk-correct').click();
      steps++;
    }
    done = await app.getByTestId('walk-done').waitFor({ timeout: 8_000 }).then(() => true, () => false);
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/walk.png` });
  check('3. 모바일 390×844 걷기 완주', done, app ? `${steps}지점 → 완료 화면` : '걷기 화면을 찾지 못함');
  await c.close();
}

// 4. og:title · og:image (링크 미리보기)
{
  const html = await getText(root);
  const og = (p) =>
    html.match(new RegExp(`<meta[^>]+property=["']og:${p}["'][^>]*content=["']([^"']*)["']`, 'i'))?.[1] ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*property=["']og:${p}["']`, 'i'))?.[1];
  const title = og('title');
  const image = og('image');
  let img = null;
  if (image) img = await head(new URL(image, root).href);
  const ok = !!title && !!img && img.status === 200 && img.type.startsWith('image/');
  const detail = `og:title=${title ? `"${title}"` : '없음'}, og:image=${image ?? '없음'}${img ? ` (${img.status} ${img.type})` : ''}`;
  // Claude 사이트의 미리보기는 claude.ai가 만든다(앱이 바꿀 수 없음) → 참고로만 남긴다
  check('4. og:title·og:image 응답', ok ? true : onClaude ? 'warn' : false, onClaude && !ok ? `${detail} — claude.ai가 만드는 미리보기` : detail);
}

// 5. 시크릿(새 컨텍스트)에서 재확인 + /manual 직접 접근
{
  const c = await ctx({ viewport: { width: 1280, height: 800 } });
  const page = await c.newPage();
  const errs = watch(page);
  await page.goto(root, { waitUntil: 'domcontentloaded' }).catch(() => null);
  const app = await findIn(page, '[data-testid="demo-card"]');
  check('5. 시크릿 창(새 컨텍스트) 재확인', !!app && (await app.locator('[data-testid="demo-card"]').count()) === 3, app ? '데모 카드 3개' : '앱이 열리지 않음');
  const res = await page.goto(at('/manual', 'manual'), { waitUntil: 'domcontentloaded' }).catch(() => null);
  const man = await findIn(page, '[data-testid="manual-body"]', 20_000);
  const status = res?.status();
  const okStatus = hash || status === 200;
  check('6. /manual 직접 접근', okStatus && !!man, `${hash ? at('/manual', 'manual') : `${status ?? '응답 없음'}`}${man ? ', 본문·목차 표시' : ', 본문을 찾지 못함'}`);
  if (man) {
    await page.waitForTimeout(1500); // Claude 사이트는 내려받기 기능의 답을 받은 뒤 버튼을 감출 수 있다
    const buttons = await man.locator('button[data-testid^="dl-"]').count();
    const off = await man.locator('[data-testid="dl-off"]').count();
    const video = await man.locator('[data-testid="manual-video"]').count();
    // 내려받기를 못 쓰는 화면에서는 버튼을 감추고 안내하도록 만들었다 → 실패가 아니라 참고
    const state = video === 1 && buttons >= 3 ? true : video === 1 && off ? 'warn' : false;
    check('6-1. 내려받기 버튼·영상', state, off ? `이 화면에서는 내려받기를 쓸 수 없어 버튼을 감춤(영상 ${video}개는 표시)` : `버튼 ${buttons}개, 영상 ${video}개`);
  }
  await page.waitForTimeout(800);
  const mine = appErrors(errs, page, man ?? app);
  check('6-2. 콘솔 에러 0건(/manual 포함)', mine.length === 0, mine.length ? mine.slice(0, 3).map((e) => e.text).join(' | ') : '0건');
  await c.close();
}

// 내려받기 파일(일반 배포만: 해시 배포는 파일이 앱 프레임 쪽 주소에 있다)
if (!hash) {
  const files = ['manual/manual.pdf', 'manual/deck.pdf', 'manual/deck.pptx', 'manual/demo.mp4', 'og.png'];
  const got = await Promise.all(files.map(async (f) => [f, await head(new URL(f, base).href)]));
  const bad = got.filter(([, r]) => r.status !== 200 || r.type.includes('text/html'));
  check('7. 내려받기 파일 200', bad.length === 0, bad.length ? bad.map(([f, r]) => `${f} ${r.status}`).join(', ') : `${files.length}개 모두 200`);
}

await browser.close();
await srv?.close();

console.log(`\n| 검사 | 결과 | 내용 |\n| --- | --- | --- |`);
for (const r of results) console.log(`| ${r.name} | ${r.mark} | ${r.detail.replaceAll('|', '\\|')} |`);
console.log(`\n스크린샷: ${OUT}/desktop.png · ${OUT}/mobile.png · ${OUT}/walk.png`);
const failed = results.filter((r) => r.mark === '❌').length;
console.log(failed ? `\n실패 ${failed}건` : '\n모두 통과');
process.exit(failed ? 1 : 0);
