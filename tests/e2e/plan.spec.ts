import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { path } from './helpers';

test('7. 일정: 시험일 → 5세션 → .ics에 VEVENT 5개 이상', async ({ page }) => {
  test.skip(!!process.env.E2E_ARTIFACT, 'Claude 사이트 판은 Claude 내려받기 기능으로 저장한다 → artifact.spec.ts B에서 검사');
  await page.goto(path('/set/demo-history10/plan'));
  const exam = new Date(Date.now() + 60 * 24 * 3600 * 1000);
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(exam);
  await page.getByTestId('exam-date').fill(ymd);
  await expect(page.getByTestId('dday')).toContainText('D-');
  await expect(page.getByTestId('plan-session')).toHaveCount(5);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('ics-download').click()]);
  expect(download.suggestedFilename()).toMatch(/^locipass-demo-history10-\d{8}\.ics$/);
  const ics = readFileSync(await download.path(), 'utf8');
  expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBeGreaterThanOrEqual(5);
  expect(ics).toContain('TZID=Asia/Seoul');
  expect(ics).toContain('BEGIN:VALARM');
  expect(ics).toContain('\r\n');
  expect(ics).toMatch(/SUMMARY:로키패스 1회차 — 한국사/);
});

test('8. 설정: 데모로 계속 + 잘못된 키는 401 메시지와 데모 버튼', async ({ page }) => {
  let hits = 0;
  await page.route('https://api.openai.com/**', async (route) => {
    hits++;
    await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Incorrect API key provided: sk-test-****0000', type: 'invalid_request_error' } }) });
  });
  await page.goto(path('/settings'));
  await expect(page.getByTestId('privacy-note')).toContainText('키는 이 브라우저에만 저장되고 어디로도 전송되지 않습니다(호출 대상 제공자 제외)');
  // 키 없이 데모로 계속
  await page.getByTestId('provider-openai').click();
  await page.getByTestId('continue-demo').click();
  await expect(page.getByTestId('provider-demo')).toHaveAttribute('aria-checked', 'true');
  // 잘못된 키 → 401 메시지 + 데모 버튼
  await page.getByTestId('provider-openai').click();
  const fake = 'sk-test-wrongkey-0000000000000000';
  await page.getByTestId('api-key').fill(fake);
  await page.getByTestId('save-key').click();
  await expect(page.getByText(/저장된 키 sk-/)).toBeVisible();
  await expect(page.locator('body')).not.toContainText(fake);
  await page.getByTestId('test-connection').click();
  const err = page.getByTestId('test-error');
  await expect(err).toContainText('API 키가 거부되었습니다');
  await expect(err).not.toContainText('wrongkey');
  expect(hits).toBeGreaterThan(0);
  await err.getByRole('button', { name: '데모로 계속' }).click();
  await expect(page.getByTestId('demo-card')).toHaveCount(3);
});
