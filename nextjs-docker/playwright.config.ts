import { defineConfig, devices } from '@playwright/test';

const port = 3498;

/* The tests look at the last production build, the way Cloudflare serves it. */
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 2,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, viewport: { width: 1280, height: 720 } },
  projects: [
    { name: 'chrome', use: { channel: 'chrome' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
    {
      name: 'firefox',
      testMatch: 'sound.spec.ts',
      use: {
        browserName: 'firefox',
        launchOptions: {
          firefoxUserPrefs: {
            /* as visitors have it: nothing is heard before a press */
            'media.autoplay.default': 1,
            'media.autoplay.blocking_policy': 0,
            /* the process that decodes sound does not start in the test build */
            'media.allow-audio-non-utility': true,
          },
        },
      },
    },
    { name: 'phone', use: { ...devices['iPhone 14'] }, testMatch: 'phone.spec.ts' },
  ],
  webServer: {
    /* no email service: the tests never send anything */
    command: `npm start -- --ip 127.0.0.1 --port ${port} --var RESEND_API_KEY:`,
    port,
  },
});
