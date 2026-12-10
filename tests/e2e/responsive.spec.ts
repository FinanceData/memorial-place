import { expect, test } from '@playwright/test';
import { path } from './helpers';

test.describe('모바일 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('9. 하단 탭 5개, 걷기 버튼이 하단 30% 안', async ({ page }) => {
    await page.goto(path('/set/demo-osi7/walk'));
    const tabs = page.getByTestId('bottom-tabs');
    await expect(tabs).toBeVisible();
    await expect(tabs.getByRole('link')).toHaveCount(5);
    await expect(page.getByTestId('sidebar')).toBeHidden();
    const btn = page.getByTestId('walk-reveal');
    await expect(btn).toBeVisible();
    const box = (await btn.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(844 * 0.7);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    expect(box.height).toBeGreaterThanOrEqual(44);
  });
});

test('10. /manual 직접 진입·새로고침에서도 404가 아님', async ({ page }) => {
  const res = await page.goto(path('/manual'));
  expect(res?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: '사용설명서', level: 1 })).toBeVisible();
  await expect(page.getByTestId('manual-body')).toBeVisible();
  const again = await page.reload();
  expect(again?.status()).toBe(200);
  await expect(page.getByTestId('manual-toc')).toBeVisible();
  await expect(page.getByTestId('dl-pdf')).toBeVisible();
});
