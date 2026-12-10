// 사용설명서용 스크린샷 13장(01~13) + 발표자료용 4장(14~17) → docs/img/ (데스크톱 1440×900, 모바일 390×844, 2배 해상도)
// 사용: npm run build && node scripts/shots.mjs   (또는 npm run shots)
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { icsEvents, kstToday } from './lib/ics-events.mjs';
import { startStatic } from './lib/static-server.mjs';

const OUT = 'docs/img';
const EXAM = process.env.EXAM_DATE ?? '2027-03-07';
mkdirSync(OUT, { recursive: true });

const srv = await startStatic([
  { prefix: '/', dir: 'dist' },
  { prefix: '/_stage/', dir: 'video/stage' },
]);
// 날짜 입력칸을 '2027. 03. 07.' 한국어 형식으로 그리려면 브라우저 프로세스의 언어 환경이 한국어여야 한다
const browser = await chromium.launch({
  args: ['--lang=ko-KR'],
  env: { ...process.env, LANG: 'ko_KR.UTF-8', LANGUAGE: 'ko', LC_ALL: 'ko_KR.UTF-8' },
});
const ctxOpts = { locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, colorScheme: 'light' };
const desk = await browser.newContext({ ...ctxOpts, viewport: { width: 1440, height: 900 } });
const page = await desk.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));

const go = async (p) => {
  await page.goto(srv.url + p);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400);
};
const shot = async (name, opts = {}) => {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${name}.png`, ...opts });
  console.log('saved', name);
};
const byTest = (id) => page.getByTestId(id);

// 0) 진행 기록을 조금 만들어 둔다: OSI 걷기 완주(2개 틀림) → 복습 일정·오답방이 생긴다
await go('/set/demo-osi7/walk');
for (let i = 1; i <= 7; i++) {
  await byTest('walk-reveal').click();
  await (i === 4 || i === 6 ? byTest('walk-wrong') : byTest('walk-correct')).click();
}
await byTest('walk-done').waitFor();

// 01 홈
await go('/');
await shot('01-home');

// 02 자료 입력
await go('/new');
await byTest('sample').click();
await page.locator('#new-exam-date').fill(EXAM);
await page.locator('#new-exam-date').blur();
await shot('02-new-source');

// 03 청크 확인
await byTest('analyze').click();
await page.waitForURL(/\/new\/chunks/);
await page.waitForTimeout(300);
await shot('03-new-chunks');

// 04 지점 배정
await byTest('to-palace').click();
await page.waitForURL(/\/new\/palace/);
await page.locator('[data-template="home-10"]').click();
await shot('04-new-palace');

// 05 장면 카드(앞면) — 방금 만든 내 세트
await byTest('create-set').click();
await page.waitForURL(/\/set\/u-[^/]+\/cards/);
await page.waitForTimeout(1200);
await shot('05-cards-front');

// 06 장면 카드(뒤집은 뒤) — OSI 데모의 1·2번 카드
await go('/set/demo-osi7/cards');
const cards = byTest('scene-card');
await cards.nth(0).getByRole('button', { name: /뒤집어 정답 보기/ }).click();
await cards.nth(1).getByRole('button', { name: /뒤집어 정답 보기/ }).click();
await page.waitForTimeout(900);
await page.evaluate(() => window.scrollTo(0, 260));
await shot('06-cards-back');

// 07 걷기(정답 공개)
await go('/set/demo-osi7/walk');
await byTest('walk-reveal').click();
await byTest('walk-correct').click();
await byTest('walk-reveal').click();
await byTest('walk-correct').click();
await byTest('walk-reveal').click();
await page.waitForTimeout(500);
await shot('07-walk');

// 08 콕 집어 퀴즈(정답)
await go('/set/demo-osi7/quiz?s=3');
await byTest('quiz-input').fill('패킷이랑 라우터');
await byTest('quiz-submit').click();
await byTest('quiz-result').waitFor();
await shot('08-quiz-correct');

// 09 콕 집어 퀴즈(오답, 4지선다)
await go('/set/demo-osi7/quiz?s=5&mode=choice');
const choices = byTest('choice');
const n = await choices.count();
for (let i = 0; i < n; i++) {
  const t = (await choices.nth(i).textContent()) ?? '';
  if (!t.includes('세션')) {
    await choices.nth(i).click();
    break;
  }
}
await byTest('quiz-result').waitFor();
await shot('09-quiz-wrong');

// 10 오답방
await go('/set/demo-osi7/wrong');
await shot('10-wrong-room');

// 11 일정·.ics
await go('/set/demo-osi7/plan');
await byTest('exam-date').fill(EXAM);
await byTest('exam-date').blur();
await page.waitForTimeout(500);
await shot('11-plan');
const icsDownload = page.waitForEvent('download');
await byTest('ics-download').click();
const icsText = readFileSync(await (await icsDownload).path(), 'utf8');

// 12 설정(키 입력 칸은 비운 채로)
await go('/settings');
await byTest('provider-openai').click();
await page.waitForTimeout(300);
await shot('12-settings');

// 13 모바일 걷기
const mob = await browser.newContext({ ...ctxOpts, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const mp = await mob.newPage();
await mp.goto(srv.url + '/set/demo-history10/walk');
await mp.getByTestId('walk-reveal').click();
await mp.getByTestId('walk-correct').click();
await mp.getByTestId('walk-reveal').click();
await mp.waitForTimeout(600);
await mp.screenshot({ path: `${OUT}/13-mobile-walk.png` });
console.log('saved 13-mobile-walk');

// ── 발표자료용 ─────────────────────────────────────────────────────────────
// 14~16 모바일 3분할(같은 OSI 데모): 걷기 → 콕 집어 퀴즈(정답) → 오답방
const m2 = await browser.newContext({ ...ctxOpts, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const q = await m2.newPage();
await q.goto(srv.url + '/set/demo-osi7/walk');
for (let i = 0; i < 2; i++) {
  await q.getByTestId('walk-reveal').click();
  await q.getByTestId('walk-correct').click();
}
await q.getByTestId('walk-reveal').click();
await q.waitForTimeout(600);
await q.screenshot({ path: `${OUT}/14-mobile-walk-osi.png` });
console.log('saved 14-mobile-walk-osi');
await q.goto(srv.url + '/set/demo-osi7/quiz?s=6');
await q.getByTestId('quiz-input').fill('형식 변환 아니면 압축');
await q.getByTestId('quiz-submit').click();
await q.getByTestId('quiz-result').scrollIntoViewIfNeeded();
await q.waitForTimeout(600);
await q.screenshot({ path: `${OUT}/15-mobile-quiz.png` });
console.log('saved 15-mobile-quiz');
await q.goto(srv.url + '/set/demo-osi7/quiz?s=5');
await q.getByTestId('quiz-input').fill('모르겠어요');
await q.getByTestId('quiz-submit').click();
await q.goto(srv.url + '/set/demo-osi7/wrong');
await q.getByTestId('wrong-item').first().waitFor();
await q.waitForTimeout(600);
await q.screenshot({ path: `${OUT}/16-mobile-wrong.png` });
console.log('saved 16-mobile-wrong');

// 17 캘린더: 11번에서 내려받은 .ics를 녹화 무대의 월간 달력으로 그린 예시 화면
const cal = await desk.newPage();
await cal.setViewportSize({ width: 1280, height: 720 });
await cal.goto(srv.url + '/_stage/index.html');
await cal.evaluate(([events, today]) => {
  stage.calendar(events, today);
  stage.show('calendar');
}, [icsEvents(icsText), kstToday()]);
await cal.waitForTimeout(4500);
await cal.locator('#screen').screenshot({ path: `${OUT}/17-calendar.png` });
console.log('saved 17-calendar');

await browser.close();
await srv.close();
if (errors.length) {
  console.error('page errors:\n' + errors.join('\n'));
  process.exit(1);
}
