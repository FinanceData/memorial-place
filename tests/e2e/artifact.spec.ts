import { statSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { path, watchConsole } from './helpers';

// Claude 사이트 판(npm run e2e:artifact)에서만 돈다. Claude의 내려받기 기능 자리에 똑같은 모양의 대역을 두고,
// 앱이 넘기는 파일 이름·내용과 실패 코드별 안내를 확인한다(실제 저장 창은 Claude 사이트가 띄운다).
test.skip(!process.env.E2E_ARTIFACT, 'Claude 사이트 판에서만(npm run e2e:artifact)');

type Mode = 'ok' | 'null' | 'rate_limited' | 'host_unavailable';
interface Saved {
  filename: string;
  size: number;
  text: string;
}

async function stubClaude(page: Page, mode: Mode) {
  await page.addInitScript((m: Mode) => {
    const w = window as unknown as { __saved: Saved[]; claude: unknown };
    w.__saved = [];
    w.claude = {
      use: async (name: string) => {
        await new Promise((r) => setTimeout(r, 30));
        if (name !== 'downloads' || m === 'null') return null;
        return Object.freeze({
          save: async ({ filename, data }: { filename: string; data: Blob | string }) => {
            if (m !== 'ok') throw { code: m, message: m };
            const blob = typeof data === 'string' ? new Blob([data]) : data;
            w.__saved.push({ filename, size: blob.size, text: /\.(ics|json)$/.test(filename) ? await blob.text() : '' });
            return { status: 'saved' };
          },
        });
      },
    };
  }, mode);
}
const saved = (page: Page) => page.evaluate(() => (window as unknown as { __saved: Saved[] }).__saved);

test('A. 사용설명서: 짧은 주소 #manual, PDF 2종·영상을 그대로 넘긴다(PPTX 버튼 없음)', async ({ page }) => {
  const errors = watchConsole(page);
  await stubClaude(page, 'ok');
  await page.goto('/#manual');
  await expect(page.getByTestId('manual-body')).toBeVisible();
  await expect(page.getByTestId('dl-pptx')).toHaveCount(0);
  for (const key of ['pdf', 'deck', 'mp4']) {
    const before = (await saved(page)).length;
    await page.getByTestId(`dl-${key}`).click();
    await expect.poll(async () => (await saved(page)).length).toBe(before + 1);
  }
  const got = Object.fromEntries((await saved(page)).map((s) => [s.filename, s.size]));
  expect(got).toEqual({
    'locipass-manual.pdf': statSync('public/manual/manual.pdf').size,
    'locipass-deck.pdf': statSync('public/manual/deck.pdf').size,
    'locipass-demo.mp4': statSync('public/manual/demo.mp4').size,
  });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('B. 일정: .ics를 Claude 내려받기로 넘긴다(VEVENT 5개 이상)', async ({ page }) => {
  await stubClaude(page, 'ok');
  await page.goto(path('/set/demo-history10/plan'));
  const exam = new Date(Date.now() + 60 * 24 * 3600 * 1000);
  await page.getByTestId('exam-date').fill(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(exam));
  await expect(page.getByTestId('plan-session')).toHaveCount(5);
  await page.getByTestId('ics-download').click();
  await expect.poll(async () => (await saved(page)).length).toBe(1);
  const [ics] = await saved(page);
  expect(ics.filename).toMatch(/^locipass-demo-history10-\d{8}\.ics$/);
  expect((ics.text.match(/BEGIN:VEVENT/g) ?? []).length).toBeGreaterThanOrEqual(5);
  expect(ics.text).toContain('BEGIN:VALARM');
});

test('C. 내려받기를 못 쓰는 화면: 버튼을 감추고 안내, 콘솔 에러 0', async ({ page }) => {
  const errors = watchConsole(page);
  await stubClaude(page, 'null');
  await page.goto('/#manual');
  await expect(page.getByTestId('dl-off')).toBeVisible();
  await expect(page.getByTestId('dl-pdf')).toHaveCount(0);
  await expect(page.getByTestId('manual-video')).toBeVisible();
  await page.goto(path('/set/demo-osi7/plan'));
  await expect(page.getByTestId('ics-off')).toBeVisible();
  expect(errors, errors.join('\n')).toEqual([]);
});

for (const [mode, text] of [
  ['rate_limited', '잠시 뒤 다시 눌러'],
  ['host_unavailable', '브라우저나 컴퓨터에서'],
] as const) {
  test(`D. 저장 실패 코드 ${mode} → 안내 문구`, async ({ page }) => {
    await stubClaude(page, mode);
    await page.goto('/#manual');
    await page.getByTestId('dl-pdf').click();
    await expect(page.getByRole('status').or(page.getByRole('alert')).filter({ hasText: text })).toBeVisible();
  });
}
