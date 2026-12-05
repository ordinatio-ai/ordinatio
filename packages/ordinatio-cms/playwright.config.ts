import { defineConfig, devices } from '@playwright/test';

// The specs in e2e/ build their own pages with page.setContent, so no web server is needed.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  projects: [{ name: 'smoke', use: { ...devices['Desktop Chrome'] } }],
});
