import { expect, test } from '@playwright/test';
import { path } from './helpers';

test('(추가) 내 자료로 만들기: 붙여넣기 → 청크 → 지점 → 장면 → 걷기', async ({ page }) => {
  await page.goto(path('/new'));
  await page.getByTestId('sample').click();
  await expect(page.getByTestId('char-count')).not.toHaveText(/^0 \//);
  await page.getByTestId('analyze').click();
  await expect(page).toHaveURL(/\/new\/chunks/);
  await expect(page.getByTestId('chunk-row')).toHaveCount(10);
  // 순서 바꾸기·삭제가 동작한다
  const firstAnswer = await page.getByTestId('chunk-answer').first().inputValue();
  await page.getByRole('button', { name: '1번을 아래로' }).click();
  await expect(page.getByTestId('chunk-answer').nth(1)).toHaveValue(firstAnswer);
  await page.getByRole('button', { name: '1번을 위로' }).isDisabled();
  await page.getByTestId('to-palace').click();
  await expect(page).toHaveURL(/\/new\/palace/);
  await expect(page.getByTestId('template-card')).toHaveCount(4);
  await page.locator('[data-template="commute-subway"]').click();
  await expect(page.getByTestId('station-row')).toHaveCount(10);
  // 지점을 지우면 진행 버튼이 비활성되고 이유가 보인다
  await page.getByRole('button', { name: '10번 지점 삭제' }).click();
  await expect(page.getByTestId('create-set')).toBeDisabled();
  await expect(page.getByTestId('palace-reason')).toContainText('지점을 1개 더 추가하거나 청크를 합치세요');
  await page.getByTestId('add-station').click();
  await expect(page.getByTestId('create-set')).toBeDisabled();
  await page.getByTestId('station-name').last().fill('사무실 내 자리');
  await expect(page.getByTestId('create-set')).toBeEnabled();
  await page.getByTestId('create-set').click();
  await expect(page).toHaveURL(/\/set\/u-[^/]+\/cards/);
  await expect(page.getByTestId('scene-card')).toHaveCount(10);
  await expect(page.getByTestId('scene-text').first()).not.toBeEmpty();
  await page.getByTestId('start-walk').click();
  await expect(page.getByTestId('walk-station')).toHaveText('집 앞 버스정류장');
  // 새로고침해도 세트가 남는다
  await page.reload();
  await expect(page.getByTestId('walk-station')).toHaveText('집 앞 버스정류장');
});
