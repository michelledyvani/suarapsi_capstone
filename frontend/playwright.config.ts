import { defineConfig, devices } from '@playwright/test';

/**
 * E2E Playwright. Jalankan dengan backend + frontend hidup:
 *   1) terminal: npm run dev:backend && npm run dev:frontend
 *   2) npx playwright install chromium (sekali)
 *   3) npm run test:e2e --workspace=frontend
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
