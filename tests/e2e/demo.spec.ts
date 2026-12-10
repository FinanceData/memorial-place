import { expect, test } from '@playwright/test';
import { path, watchConsole } from './helpers';

test('1. 홈: 데모 3카드가 보이고 콘솔 에러 0건', async ({ page }) => {
  const errors = watchConsole(page);
  const t0 = Date.now();
  await page.goto(path('/'));
  const cards = page.getByTestId('demo-card');
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText('OSI 7계층');
  await expect(cards.nth(1)).toContainText('금융·투자 법규');
  await expect(cards.nth(2)).toContainText('한국사');
  await expect(page.getByTestId('today')).toBeVisible();
  expect(Date.now() - t0).toBeLessThan(5000);
  await page.waitForTimeout(500);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('2. OSI 데모 진입: 카드 7장, 첫 카드를 뒤집으면 "물리 계층"', async ({ page }) => {
  await page.goto(path('/'));
  await page.getByTestId('demo-card').first().click();
  await expect(page).toHaveURL(/demo-osi7\/cards/);
  const cards = page.getByTestId('scene-card');
  await expect(cards).toHaveCount(7);
  const first = cards.first();
  const flip = first.getByRole('button', { name: /뒤집어 정답 보기/ });
  await expect(flip).toHaveAttribute('aria-pressed', 'false');
  await flip.click();
  await expect(first.getByRole('button', { name: /앞면 보기/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(first.getByTestId('card-answer')).toContainText('물리 계층');
});
