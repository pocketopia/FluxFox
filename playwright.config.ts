import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';

const cfg = JSON.parse(fs.readFileSync('./ship.config.json', 'utf8'));

export default defineConfig({
  testDir: './tests',
  timeout: 35000,
  retries: 0,
  use: {
    baseURL: cfg.devServerUrl,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: cfg.devCommand,
    url: `${cfg.devServerUrl}/login`,
    timeout: 60000,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'Desktop-Chrome', use: { ...devices['Desktop Chrome'] } },
    { name: 'iPhone-WebKit', use: { ...devices['iPhone 15 Pro'] } },
  ],
});
