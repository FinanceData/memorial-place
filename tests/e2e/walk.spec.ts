import { expect, test } from '@playwright/test';
import { openDemo, path } from './helpers';

test('3. 걷기: 1→7지점 완주, 진행 바 100%, 완료 화면', async ({ page }) => {
  await openDemo(page, 'demo-osi7', 'walk');
  const bar = page.getByTestId('progress');
  for (let i = 1; i <= 7; i++) {
    await expect(page.getByTestId('walk-step')).toContainText(`${i} / 7`);
    // 키보드만으로: Space 정답 보기 → 1 맞음
    await page.keyboard.press('Space');
    await expect(page.getByTestId('walk-answer')).toBeVisible();
    if (i === 1) await expect(page.getByTestId('walk-answer')).toContainText('물리 계층');
    await page.keyboard.press('1');
  }
  await expect(page.getByTestId('walk-done')).toBeVisible();
  await expect(page.getByTestId('walk-done')).toContainText('완주했어요');
  await expect(bar).toHaveAttribute('aria-valuenow', '100');
  await expect(page.getByTestId('walk-done')).toContainText('다음 복습');
});

for (const storage of ['idb', 'local'] as const) {
  test(`6. 새로고침 후에도 진행·오답방 유지 (${storage === 'idb' ? 'IndexedDB' : 'localStorage 폴백'})`, async ({ page }) => {
    const q = storage === 'local' ? '?storage=local' : '';
    await page.goto(path(`/set/demo-finance10/walk`) + q);
    // 1번 방 맞음, 2번 방 틀림
    await page.getByTestId('walk-reveal').click();
    await page.getByTestId('walk-correct').click();
    await page.getByTestId('walk-reveal').click();
    await page.getByTestId('walk-wrong').click();
    await expect(page.getByTestId('walk-step')).toContainText('3 / 10');
    await page.waitForTimeout(400);
    await page.reload();
    await page.goto(path('/set/demo-finance10/wrong') + q);
    await expect(page.getByTestId('wrong-item')).toHaveCount(1);
    await expect(page.getByTestId('wrong-item').first()).toContainText('2.');
    await page.goto(path('/set/demo-finance10/plan') + q);
    await expect(page.getByTestId('stats')).toContainText('50%');
    await page.goto(path('/') + q);
    await expect(page.getByTestId('due-count')).not.toContainText('0개');
  });
}
