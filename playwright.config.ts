import fs from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 4174);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CONTAINER_CHROMIUM_PATH =
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';

const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (fs.existsSync(CONTAINER_CHROMIUM_PATH) ? CONTAINER_CHROMIUM_PATH : undefined);

const launchOptions = executablePath
  ? {
      executablePath,
      headless: true,
      chromiumSandbox: false,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
      ],
    }
  : {
      headless: true,
    };

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        launchOptions,
      },
    },
  ],
  webServer: {
    command: `node server.ts --port=${PORT}`,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DISABLE_HMR: 'true',
      PORT: String(PORT),
    },
    url: `${BASE_URL}/api/mp/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
