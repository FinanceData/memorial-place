import { expect, test } from '@playwright/test';
import { answerPick, path } from './helpers';

test('4. 콕 집어 퀴즈: 키워드 2개 → 정답, 해설은 채점 후에만', async ({ page }) => {
  await page.goto(path('/set/demo-osi7/quiz?s=3'));
  await expect(page.getByTestId('quiz-station')).toHaveText('거실 소파');
  // 채점 전: 해설·정답 문장이 없다
  await expect(page.getByTestId('exam-point')).toHaveCount(0);
  await expect(page.getByText('네트워크 계층은 패킷')).toHaveCount(0);
  await answerPick(page, '패킷이랑 라우터');
  await expect(page.getByTestId('quiz-verdict')).toContainText('정답');
  await expect(page.getByTestId('exam-point')).toBeVisible();
  await expect(page.getByTestId('exam-point')).toContainText('네트워크 계층');
  await expect(page.getByTestId('quiz-score')).toContainText('1/1');
});

test('5. 오답: 틀린 방이 오답방에 나타나고 3연속 정답이면 사라짐', async ({ page }) => {
  await page.goto(path('/set/demo-osi7/quiz?s=1'));
  await expect(page.getByTestId('quiz-station')).toHaveText('현관');
  await answerPick(page, '모르겠어요');
  await expect(page.getByTestId('quiz-verdict')).toContainText('아쉬워요');
  await page.goto(path('/set/demo-osi7/wrong'));
  await expect(page.getByTestId('wrong-item')).toHaveCount(1);
  await expect(page.getByTestId('wrong-item').first()).toContainText('현관');
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId('quiz-station')).toHaveText('현관');
    await answerPick(page, '물리 계층');
    await expect(page.getByTestId('quiz-verdict')).toContainText('정답');
    await page.getByTestId('quiz-next').click();
  }
  await expect(page.getByTestId('wrong-empty')).toBeVisible();
  await expect(page.getByTestId('wrong-empty')).toContainText('오답방이 비었어요');
  await expect(page.getByTestId('wrong-empty')).toContainText('다음 복습');
});
