import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/browser', fullyParallel: true, workers: 4, reporter: 'line',
  use: { baseURL: 'http://localhost:4340', ...devices['Pixel 5'], viewport: { width: 375, height: 740 } },
  webServer: { command: 'node --env-file=tests/review.env node_modules/astro/bin/astro.mjs preview --outDir dist-review --port 4340', url: 'http://localhost:4340/', reuseExistingServer: false },
});
