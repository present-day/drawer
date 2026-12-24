import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 4173)

// On in real Chrome and off in Playwright's, where a smooth scroll just jumps.
const launchOptions = { args: ['--enable-smooth-scrolling'] }

export default defineConfig({
  testDir: '.',
  testMatch: process.env.NIGHTLY ? '*.nightly.ts' : '*.e2e.ts',
  outputDir: '../node_modules/.e2e-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : 4,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions } },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    // Only Chromium can be sent real touch input, so touch gestures run here.
    { name: 'touch', use: { ...devices['Pixel 7'], launchOptions } },
  ],
  webServer: {
    command: `vite build --config e2e/vite.config.mts && vite preview --config e2e/vite.config.mts --host 127.0.0.1 --port ${port} --strictPort`,
    cwd: '..',
    port,
    reuseExistingServer: false,
  },
})
