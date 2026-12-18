import { test, expect } from '@playwright/test';

// 앱 계약(AGENTS.md)을 확인하는 기본 테스트. 스택을 바꿔도 통과해야 한다.

test('[smoke] /health 가 200 OK를 돌려준다', async ({ request }) => {
  const res = await request.get('/health');
  expect(res.status()).toBe(200);
  expect((await res.text()).trim()).toBe('OK');
});

test('[smoke] 첫 화면이 열린다', async ({ page }) => {
  const res = await page.goto('/');
  expect(res?.ok()).toBeTruthy();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
