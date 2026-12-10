import { readFileSync, statSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { watchConsole } from './helpers';

// 파일 제출용 오프라인 판(release/locipass.zip · release/locipass.html)을 파일로 열어 검사한다.
// npm run e2e:offline 이 ZIP을 풀고 E2E_FILE_URL(폴더 판)과 E2E_SINGLE_URL(한 파일 판)을 넘긴다.
const folder = process.env.E2E_FILE_URL;
const single = process.env.E2E_SINGLE_URL;

test.skip(!folder || !single, '오프라인 판에서만(npm run e2e:offline)');

/** 사용설명서 본문 그림을 모두 화면에 불러온 뒤(지연 로딩) 제대로 열린 그림 수를 센다 */
async function loadedImages(page: Page) {
  const imgs = page.getByTestId('manual-body').locator('img');
  const n = await imgs.count();
  for (let i = 0; i < n; i++) await imgs.nth(i).scrollIntoViewIfNeeded();
  await expect.poll(() => imgs.evaluateAll((els) => els.filter((e) => (e as HTMLImageElement).naturalWidth > 0).length)).toBe(n);
  return n;
}

test('O1. ZIP 판 사용설명서: 영상 재생 준비 · 그림 13장 · 내려받기 4개, 콘솔 에러 0건', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto(`${folder}#/manual`);
  const video = page.locator('video[data-testid="manual-video"]');
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
  expect(await video.evaluate((v: HTMLVideoElement) => Math.round(v.duration))).toBe(160);
  expect(await loadedImages(page)).toBe(13);
  for (const id of ['dl-pdf', 'dl-deck', 'dl-pptx', 'dl-mp4']) await expect(page.getByTestId(id)).toBeEnabled();
  await page.evaluate(() => window.scrollTo(0, 0));
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('dl-pdf').click()]);
  expect(statSync(await download.path()).size).toBe(statSync('public/manual/manual.pdf').size);
  await page.waitForTimeout(500);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('O2. HTML 한 파일 판: 데모 진입 · 사용설명서 그림이 파일 안에 있고 영상 자리는 안내, 콘솔 에러 0건', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto(single!);
  await expect(page.getByTestId('demo-card')).toHaveCount(3);
  await page.getByTestId('demo-card').first().click();
  await expect(page.getByTestId('scene-card')).toHaveCount(7);
  await page.goto(`${single}#/manual`);
  await expect(page.getByTestId('single-note')).toBeVisible();
  await expect(page.getByTestId('manual-video')).toHaveCount(0);
  await expect(page.locator('[data-testid^="dl-"]')).toHaveCount(0);
  await expect(page.getByTestId('manual-toc')).toBeVisible();
  expect(await loadedImages(page)).toBe(13);
  const srcs = await page.getByTestId('manual-body').locator('img').evaluateAll((els) => els.map((e) => e.getAttribute('src') ?? ''));
  expect(srcs.every((s) => s.startsWith('data:image/webp;base64,'))).toBe(true);
  // 캘린더 파일(.ics)은 한 파일 판에서도 만들어 내려받는다
  await page.goto(`${single}#/set/demo-history10/plan`);
  const d = new Date(Date.now() + 20 * 864e5);
  await page.getByTestId('exam-date').fill(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  const [ics] = await Promise.all([page.waitForEvent('download'), page.getByTestId('ics-download').click()]);
  expect(readFileSync(await ics.path(), 'utf8')).toContain('BEGIN:VCALENDAR');
  await page.waitForTimeout(500);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('O3. ZIP 안에서 바로 연 경우(영상 파일 없음): 깨진 재생기 대신 압축을 풀라는 안내', async ({ page }) => {
  // 한 파일 판 표시가 없는 index.html만 따로 연 상황 = 같은 폴더에 manual/ 이 없다
  const lone = process.env.E2E_LONE_URL;
  test.skip(!lone, 'E2E_LONE_URL 이 없으면 건너뛴다');
  await page.goto(`${lone}#/manual`);
  await expect(page.getByTestId('manual-video')).toContainText('압축을 모두 푼 뒤');
});
