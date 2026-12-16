import { defineConfig } from '@playwright/test';

import { APP_REGISTRY } from './src/apps/registry.ts';
import { devicesFor, specPaths } from './playtests/coverage.ts';

const baseURL = 'http://127.0.0.1:4317';

export default defineConfig({
  testDir: '.',
  testMatch: ['**/playtests/*.spec.ts', ...APP_REGISTRY.map(app => '**/' + specPaths(app)[0])],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'mobile',
      testIgnore: APP_REGISTRY.filter(app => devicesFor(app).length === 1)
        .flatMap(app => specPaths(app).map(path => '**/' + path)),
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4317 --strictPort',
    url: baseURL,
  },
});
