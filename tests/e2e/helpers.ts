import { expect, type Page } from '@playwright/test';

/** 콘솔 에러·페이지 에러를 모은다(외부 요청 차단으로 생기는 모의 401은 제외하지 않는다 — 앱은 콘솔에 아무것도 찍지 않아야 한다) */
export function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/** 해시 라우팅 빌드(E2E_HASH=1)와 파일로 연 오프라인 판(E2E_FILE_URL=file://…/index.html)에서도 같은 테스트가 돌도록 경로를 바꾼다 */
export const path = (p: string) => (process.env.E2E_FILE_URL ? `${process.env.E2E_FILE_URL}#${p}` : process.env.E2E_HASH ? `/#${p}` : p);

export async function openDemo(page: Page, id = 'demo-osi7', tab = 'cards') {
  await page.goto(path(`/set/${id}/${tab}`));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** 콕 집어 퀴즈에서 n번 방을 주관식으로 답한다 */
export async function answerPick(page: Page, text: string) {
  await page.getByTestId('quiz-input').fill(text);
  await page.getByTestId('quiz-submit').click();
  await expect(page.getByTestId('quiz-result')).toBeVisible();
}
