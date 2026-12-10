#!/usr/bin/env node
// 시연 영상 녹화 — video/stage 무대 안에 앱(dist)을 띄우고 video/demo.srt의 9컷 시간표대로 자동 조작한다.
//  - 화면: CDP 화면 캡처(JPEG, 1920×1080 = 1280×720 × 1.5배율)를 video/raw/frames에 저장
//    (Playwright recordVideo는 배율을 무시하고 화질이 낮아 글자가 뭉개진다)
//  - 결과: video/raw/frames.ffconcat (컷 시간표에 맞춘 프레임 목록) → scripts/render-video.sh
// 사용: npm run build && npm run video:record && npm run video:render
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { startStatic } from './lib/static-server.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'video/raw');
const FRAMES = join(RAW, 'frames');
const SITE = process.env.SITE_URL ?? JSON.parse(readFileSync(join(ROOT, 'scripts/site.json'), 'utf8')).url;
const EXAM = process.env.EXAM_DATE ?? '2027-03-07';
const OSI = JSON.parse(readFileSync(join(ROOT, 'src/data/demo-osi7.json'), 'utf8'));

if (!existsSync(join(ROOT, 'dist/index.html'))) {
  console.error('dist/가 없습니다. 먼저 npm run build');
  process.exit(1);
}

// ── 컷 시간표: demo.srt가 정본(번호·시간·자막) ─────────────────────────────
const toSec = (s) => {
  const [h, m, rest] = s.split(':');
  return Number(h) * 3600 + Number(m) * 60 + Number(rest.replace(',', '.'));
};
const CUTS = readFileSync(join(ROOT, 'video/demo.srt'), 'utf8')
  .trim()
  .split(/\r?\n\r?\n/)
  .map((block) => {
    const [, time, ...text] = block.split(/\r?\n/);
    const [a, b] = time.split('-->').map((x) => toSec(x.trim()));
    return { start: a, end: b, text: text.join(' ') };
  });
const LABELS = ['로고 + 한 문장', '문제 장면', '홈 → 데모 3카드', '자료 붙여넣기 → 청크 분해', '장면 카드 생성·뒤집기', '걷기 모드', '콕 집어 퀴즈 → 오답방', 'D-day → .ics → 캘린더', '근거 + URL'];
if (CUTS.length !== 9) throw new Error(`demo.srt 컷이 9개가 아닙니다: ${CUTS.length}`);

// OSI 데모: 지점 이름 → 정답·키워드(퀴즈에서 맞는 답/틀린 보기를 고르는 데 쓴다)
const stationName = Object.fromEntries(OSI.palace.stations.map((s) => [s.id, s.name]));
const OSI_BY_STATION = Object.fromEntries(OSI.chunks.map((c) => [stationName[c.stationId], c]));

// ── 준비 ──────────────────────────────────────────────────────────────────
rmSync(RAW, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });
const srv = await startStatic([
  { prefix: '/', dir: join(ROOT, 'dist') },
  { prefix: '/_stage/', dir: join(ROOT, 'video/stage') },
]);
const browser = await chromium.launch({
  // 날짜 입력칸을 한국어 형식(2027. 03. 07.)으로 그리게 한다
  args: ['--lang=ko-KR'],
  env: { ...process.env, LANG: 'ko_KR.UTF-8', LANGUAGE: 'ko', LC_ALL: 'ko_KR.UTF-8' },
});
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1.5,
  locale: 'ko-KR',
  timezoneId: 'Asia/Seoul',
  acceptDownloads: true,
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await page.goto(`${srv.url}/_stage/index.html`);
await page.evaluate((url) => {
  stage.setUrl(url);
  stage.show('blank');
}, SITE);
await page.locator('#app').evaluate((el, src) => (el.src = src), `${srv.url}/`);
const app = page.frame({ name: 'app' });
await app.waitForURL(`${srv.url}/`);
await app.getByTestId('demo-card').first().waitFor();

// ── 화면 캡처 ─────────────────────────────────────────────────────────────
const cdp = await ctx.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', async (f) => {
  const file = `${String(frames.length + 1).padStart(6, '0')}.jpg`;
  writeFileSync(join(FRAMES, file), Buffer.from(f.data, 'base64'));
  frames.push({ t: f.metadata.timestamp ?? Date.now() / 1000, file });
  await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
await page.waitForTimeout(800);

// ── 조작 도우미 ───────────────────────────────────────────────────────────
const now = () => Date.now() / 1000;
let T0 = now();
/** 이번 컷 시작부터 sec초가 될 때까지 기다린다(조작 시간이 들쭉날쭉해도 컷 안의 박자를 지킨다) */
const at = async (sec) => {
  const wait = T0 + sec - now();
  if (wait > 0) await page.waitForTimeout(wait * 1000);
};
const stageCall = (fn, ...args) => page.evaluate(([f, a]) => window.stage[f](...a), [fn, args]);
/** 화면 밖이면 부드럽게 스크롤해 가운데로 */
async function reveal(loc) {
  const moved = await loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    if (r.top >= 8 && r.bottom <= innerHeight - 4) return false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return true;
  });
  if (moved) await page.waitForTimeout(750);
}
async function pointAt(loc) {
  await reveal(loc);
  const box = await loc.boundingBox();
  if (!box) throw new Error('요소가 보이지 않습니다');
  const x = box.x + box.width / 2;
  const y = box.y + Math.min(box.height / 2, 28);
  await stageCall('cursor', x, y, true);
  await page.mouse.move(x, y, { steps: 6 });
  await page.waitForTimeout(520);
  return { x, y, box };
}
async function click(loc) {
  const { x, y, box } = await pointAt(loc);
  await stageCall('ripple', x, y);
  await loc.click({ position: { x: x - box.x, y: y - box.y } });
  await page.waitForTimeout(200);
}
async function type(loc, text) {
  await click(loc);
  await loc.pressSequentially(text, { delay: 85 });
}
async function scrollApp(y) {
  await app.evaluate((top) => window.scrollTo({ top, behavior: 'smooth' }), y);
  await page.waitForTimeout(800);
}
/** 앱 안에서 주소만 바꾸는 이동(전체 새로고침 없이 React Router가 그린다) */
async function go(path) {
  await app.evaluate((p) => {
    history.pushState({}, '', p);
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, path);
  await page.waitForTimeout(300);
}
const setTab = (name) => app.getByRole('navigation', { name: '세트 메뉴' }).getByRole('link', { name });

// ── 9컷 ───────────────────────────────────────────────────────────────────
const ACTIONS = [
  // 1 로고 + 한 문장
  async () => {
    await stageCall('show', 'title');
  },
  // 2 문제 장면: 손글씨 목록이 지워진다
  async () => {
    await stageCall('show', 'problem');
  },
  // 3 홈 → 데모 3카드 → 장면 카드 뒤집기
  async () => {
    await stageCall('show', null);
    await stageCall('cursor', 760, 300, true);
    const cards = app.getByTestId('demo-card');
    await at(1.4);
    await pointAt(cards.nth(0));
    await at(3.4);
    await pointAt(cards.nth(1));
    await at(5.2);
    await pointAt(cards.nth(2));
    await at(7.2);
    await click(cards.nth(0));
    await app.getByTestId('scene-card').first().waitFor();
    await at(10);
    await click(app.getByTestId('scene-card').nth(0));
    await at(12.6);
    await click(app.getByTestId('scene-card').nth(1));
  },
  // 4 자료 붙여넣기 → 청크 분해
  async () => {
    await click(app.getByRole('link', { name: '+ 내 자료로 만들기' }));
    await app.getByTestId('sample').waitFor();
    await at(3);
    await click(app.getByTestId('sample'));
    await at(6.5);
    await click(app.getByTestId('analyze'));
    await app.getByTestId('chunk-row').first().waitFor();
    await at(9.5);
    await scrollApp(330);
    await at(12);
    await click(app.getByRole('button', { name: '3번을 위로' }));
    await at(14.5);
    await click(app.getByRole('button', { name: '2번을 아래로' }));
    await at(17);
    await scrollApp(0);
  },
  // 5 지점 고르기 → 장면 카드 생성 → 뒤집기
  async () => {
    await click(app.getByTestId('to-palace'));
    await app.getByTestId('template-card').first().waitFor();
    await at(2.6);
    await click(app.locator('[data-template="home-10"]'));
    await at(5.5);
    await scrollApp(420);
    await at(8.5);
    await click(app.getByTestId('create-set'));
    await app.getByTestId('scene-card').first().waitFor();
    await at(11.5);
    await click(app.getByTestId('scene-card').nth(0));
    await at(14.5);
    await click(app.getByTestId('scene-card').nth(2));
    await at(17.5);
    await scrollApp(380);
    await at(20.5);
    await click(app.getByTestId('scene-card').nth(4));
  },
  // 6 걷기 모드(OSI 데모): 3곳 맞음, 1곳 틀림, 다음 지점 정답 보기
  async () => {
    await go('/set/demo-osi7/walk');
    await app.getByTestId('walk-reveal').waitFor();
    const steps = [true, true, true, false];
    let t = 1.6;
    for (const ok of steps) {
      await at(t);
      await click(app.getByTestId('walk-reveal'));
      await at(t + 2.4);
      await click(app.getByTestId(ok ? 'walk-correct' : 'walk-wrong'));
      t += 5;
    }
    await at(t);
    await click(app.getByTestId('walk-reveal'));
  },
  // 7 콕 집어 퀴즈(주관식 정답 → 4지선다 오답) → 오답방
  async () => {
    await click(setTab('콕 집어 퀴즈'));
    await app.getByTestId('quiz-station').waitFor();
    const st1 = (await app.getByTestId('quiz-station').textContent()).trim();
    const c1 = OSI_BY_STATION[st1];
    await at(2.2);
    await type(app.getByTestId('quiz-input'), `${c1.keywords[0]}, ${c1.keywords[1]}`);
    await click(app.getByTestId('quiz-submit'));
    await at(7.4);
    await click(app.getByTestId('quiz-next'));
    await at(8.8);
    await click(app.getByRole('tab', { name: '4지선다' }));
    const st2 = (await app.getByTestId('quiz-station').textContent()).trim();
    const head = OSI_BY_STATION[st2].answer.split(' (')[0];
    const choices = app.getByTestId('choice');
    const n = await choices.count();
    let wrong = choices.first();
    for (let i = 0; i < n; i++) {
      if (!(await choices.nth(i).textContent()).includes(head)) {
        wrong = choices.nth(i);
        break;
      }
    }
    await at(10.8);
    await click(wrong);
    await at(14.6);
    await click(setTab(/^오답방/));
    await app.getByTestId('wrong-item').first().waitFor();
  },
  // 8 D-day → .ics 내려받기 → 캘린더(내려받은 .ics를 무대에서 월간 달력으로 그린 예시 화면)
  async () => {
    await click(setTab('일정'));
    await app.getByTestId('exam-date').waitFor();
    await at(2);
    await click(app.getByTestId('exam-date'));
    await app.getByTestId('exam-date').fill(EXAM);
    await app.getByTestId('exam-date').blur();
    await at(4.8);
    const dl = page.waitForEvent('download');
    await click(app.getByTestId('ics-download'));
    const ics = readFileSync(await (await dl).path(), 'utf8').replace(/\r\n[ \t]/g, '');
    writeFileSync(join(RAW, 'locipass.ics'), ics);
    const events = [...ics.matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)].map((m) => {
      const start = /DTSTART[^:]*:(\d{8}T\d{6})/.exec(m[1])[1];
      const summary = /SUMMARY:(.*)/.exec(m[1])[1];
      const n = Number(/(\d+)회차/.exec(summary)?.[1] ?? 0);
      const wrongSession = summary.includes('오답');
      return { start, kind: wrongSession ? 'wrong' : 'main', title: wrongSession ? '오답 복습' : ['①10분', '②1일', '③3일', '④7일', '⑤6주'][n - 1] ?? `${n}회차` };
    });
    if (events.filter((e) => e.kind === 'main').length < 5) throw new Error('.ics에 기본 5회차가 없습니다');
    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10).replaceAll('-', '');
    await at(8.2);
    await stageCall('cursor', 0, 0, false);
    await stageCall('calendar', events, today);
    await stageCall('show', 'calendar');
  },
  // 9 근거 3줄 + URL
  async () => {
    await stageCall('show', 'closing');
  },
];

const marks = [];
for (const [i, cut] of CUTS.entries()) {
  T0 = now();
  await stageCall('chapter', i + 1, CUTS.length, LABELS[i]);
  await ACTIONS[i]();
  const dur = cut.end - cut.start;
  const over = now() - (T0 + dur);
  if (over > 0) console.warn(`⚠ 컷 ${i + 1}: ${over.toFixed(2)}초 넘침 — 넘친 부분은 잘린다`);
  await at(dur);
  marks.push({ cut: i + 1, rs: T0, re: now(), vs: cut.start, ve: cut.end });
  console.log(`컷 ${i + 1} ${LABELS[i]} — ${dur}초`);
}
await page.waitForTimeout(300);
await cdp.send('Page.stopScreencast');
await ctx.close();
await browser.close();
srv.close();

// ── 프레임 → 컷 시간표(ffconcat) ──────────────────────────────────────────
// 컷마다 [실제 시작, 실제 끝)의 프레임을 [영상 시작, 영상 끝)으로 옮기고, 컷 첫 순간에는 직전 프레임을 이어 붙인다.
const events = [];
for (const m of marks) {
  const before = frames.filter((f) => f.t <= m.rs).at(-1);
  if (before) events.push({ v: m.vs, file: before.file });
  for (const f of frames) {
    if (f.t <= m.rs || f.t >= m.re) continue;
    const v = m.vs + (f.t - m.rs);
    if (v < m.ve) events.push({ v, file: f.file });
  }
}
events.sort((a, b) => a.v - b.v);
const total = CUTS.at(-1).end;
let list = 'ffconcat version 1.0\n';
let last = null;
for (let i = 0; i < events.length; i++) {
  const d = (i + 1 < events.length ? events[i + 1].v : total) - events[i].v;
  if (d < 0.001) continue;
  list += `file 'frames/${events[i].file}'\nduration ${d.toFixed(4)}\n`;
  last = events[i].file;
}
list += `file 'frames/${last}'\n`; // concat 분리기는 마지막 항목의 duration을 쓰려면 한 번 더 적어야 한다
writeFileSync(join(RAW, 'frames.ffconcat'), list);
writeFileSync(join(RAW, 'timeline.json'), JSON.stringify({ total, cuts: marks, frames: frames.length }, null, 1));
console.log(`프레임 ${frames.length}장, 목록 ${events.length}개 → video/raw/frames.ffconcat (${total}초)`);
if (errors.length) {
  console.error('페이지 오류:', errors);
  process.exit(1);
}
