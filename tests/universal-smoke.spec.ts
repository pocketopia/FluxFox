import { test, expect } from '@playwright/test';
import fs from 'node:fs';
const cfg = JSON.parse(fs.readFileSync('./ship.config.json', 'utf8'));
for (const route of cfg.criticalRoutes || ['/']) {
  test('Smoke & viewport check: ' + route, async ({ page }) => {
    const errors: string[] = [];
    const server500s: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => { if (r.status() >= 500) server500s.push(r.status() + ' ' + r.url()); });
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    expect((await page.locator('body').innerText()).trim().length).toBeGreaterThan(10);
    await page.waitForTimeout(2000);
    await expect(page.getByText(/^loading(\.\.\.)?$/i)).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
    expect(server500s).toEqual([]);
  });
}
