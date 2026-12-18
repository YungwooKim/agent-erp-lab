import { defineConfig, devices } from '@playwright/test';

const baseURL =
  process.env.BASE_URL || `http://127.0.0.1:${process.env.APP_PORT || '3000'}`;

// 브라우저가 미리 설치된 컨테이너(에이전트 실행 환경 등)에서는
// PW_CHROMIUM_PATH로 그 실행 파일을 지정할 수 있다. CI에서는 비워 둔다.
const launchOptions = process.env.PW_CHROMIUM_PATH
  ? { executablePath: process.env.PW_CHROMIUM_PATH }
  : {};

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // CI에서 한 번만 재시도해서 '불안정(flaky)'을 따로 집계한다.
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'reports/html' }],
    ['json', { outputFile: 'reports/results.json' }],
  ],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions },
    },
  ],
});
