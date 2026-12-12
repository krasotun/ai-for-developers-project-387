import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  reporter: process.env['CALENDAR_E2E_ARTIFACTS']
    ? [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }]]
    : undefined,
  use: {
    baseURL: 'http://127.0.0.1:14200',
    browserName: 'chromium',
    timezoneId: 'America/Los_Angeles',
    trace: process.env['CALENDAR_E2E_ARTIFACTS'] ? 'on' : 'retain-on-failure',
  },
  webServer: [
    {
      cwd: '../backend',
      command:
        'node -e "if (!process.env.ConnectionStrings__Calendar) { ' +
        "console.error('Set CALENDAR_E2E_POSTGRES to an empty, isolated PostgreSQL database.'); " +
        'process.exit(1); }" && ' +
        'dotnet run --no-launch-profile --urls http://127.0.0.1:15248',
      url: 'http://127.0.0.1:15248/health',
      env: { ConnectionStrings__Calendar: process.env['CALENDAR_E2E_POSTGRES'] ?? '' },
      timeout: 120_000,
    },
    {
      command: 'npm start -- --host 127.0.0.1 --port 14200 --proxy-config e2e/proxy.conf.json',
      url: 'http://127.0.0.1:14200',
      timeout: 120_000,
    },
  ],
});
