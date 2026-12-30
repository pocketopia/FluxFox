import { test, expect, type Page } from '@playwright/test';

const REVIEWER_EMAIL = process.env.REVIEWER_EMAIL || 'aiinfinitebusiness@gmail.com';
const REVIEWER_PASSWORD = process.env.REVIEWER_PASSWORD || '@Deadman88';

async function openHydratedLogin(page: Page) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#fluxfox-login-card[data-hydrated="true"]')).toBeVisible({ timeout: 10000 });
}

test.describe('FluxFox Apple App Review & Core Operator Audit', () => {
  test('1. Guideline 4.8 & 2.1(a): No fake social OAuth buttons, rejects wrong password, signs in Reviewer', async ({ page }) => {
    await openHydratedLogin(page);

    await expect(page.locator('#login-apple-button')).toHaveCount(0);
    await expect(page.locator('#login-google-button')).toHaveCount(0);
    await expect(page.getByText(/Continue with Apple/i)).toHaveCount(0);
    await expect(page.getByText(/Continue with Google/i)).toHaveCount(0);

    await page.locator('#login-email').fill(REVIEWER_EMAIL);
    await page.locator('#login-password').fill('WrongPassword123!');
    await page.locator('#login-submit-button').click();
    await expect(page.locator('#login-error-alert')).toContainText(/Invalid email or password/i, { timeout: 10000 });

    await page.locator('#login-password').fill(REVIEWER_PASSWORD);
    await page.locator('#login-submit-button').click();
    await page.waitForURL('**/dashboard', { timeout: 15000, waitUntil: 'domcontentloaded' });
    await expect(page.locator('#fluxfox-dashboard-root')).toBeVisible();
  });

  test('2. Guidelines 2.1, 3.1.2(c), 5.1.1(i)/5.1.2(i): Demo Audio, AI Consent Modal, Pricing & 402 Gate', async ({ page }) => {
    await openHydratedLogin(page);
    await page.locator('#login-email').fill(REVIEWER_EMAIL);
    await page.locator('#login-password').fill(REVIEWER_PASSWORD);
    await page.locator('#login-submit-button').click();
    await page.waitForURL('**/dashboard', { timeout: 15000, waitUntil: 'domcontentloaded' });

    await expect(page.locator('#test-demo-card')).toBeVisible();
    const audioRes = await page.request.get('/api/assistant/demo-voice');
    expect(audioRes.status()).toBe(200);
    expect(audioRes.headers()['content-type'] || '').toMatch(/audio/i);
    expect((await audioRes.body()).byteLength).toBeGreaterThan(50000);

    const statusBanner = page.locator('#ai-consent-status-bar');
    await expect(statusBanner).toContainText('PERMISSION REQUIRED');
    await statusBanner.getByRole('button', { name: /Review & Grant Permission/i }).click();

    const modal = page.locator('#ai-data-consent-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Vapi');
    await expect(modal).toContainText('OpenAI');
    await expect(modal).toContainText('Twilio');

    const declineBtn = page.locator('#ai-consent-decline-button');
    await declineBtn.scrollIntoViewIfNeeded();
    await declineBtn.click();
    await expect(modal).toHaveCount(0);
    await expect(statusBanner).toContainText('PERMISSION REQUIRED');

    await statusBanner.getByRole('button', { name: /Review & Grant Permission/i }).click();
    await expect(modal).toBeVisible();
    const checkbox = page.locator('#ai-consent-checkbox');
    const approveBtn = page.locator('#ai-consent-approve-button');
    await checkbox.scrollIntoViewIfNeeded();
    await checkbox.uncheck();
    await expect(approveBtn).toBeDisabled();
    await checkbox.check();
    await approveBtn.scrollIntoViewIfNeeded();
    await approveBtn.click();
    await expect(statusBanner).toContainText('PERMISSION GRANTED');

    const promptRes = await page.request.post('/api/assistant/suggest-prompt', {
      data: { industry: 'plumber', companyName: 'Ridgeline Plumbing Co.' },
    });
    expect(promptRes.status()).toBe(200);
    const promptJson = (await promptRes.json()) as { systemPrompt?: string };
    expect(promptJson.systemPrompt).toContain('Ridgeline Plumbing Co.');

    const deployRes = await page.request.post('/api/assistant/deploy', {
      data: { industry: 'plumber', companyName: 'Ridgeline Plumbing Co.' },
    });
    expect(deployRes.status()).toBe(402);

    const provisionRes = await page.request.post('/api/phone/provision', {
      data: { areaCode: '415' },
    });
    expect(provisionRes.status()).toBe(402);

    const offer = page.locator('#subscription-offer');
    await expect(offer).toContainText('$99.00');
    await expect(offer).toContainText('$1,000.00');
    await expect(offer).toContainText('7-Day Free Trial');
    await expect(offer.locator('a[href="/privacy"]')).toBeVisible();
    await expect(offer.locator('a[href="/terms"]')).toBeVisible();
    await expect(offer.locator('a[href*="apple.com/legal/internet-services/itunes/dev/stdeula"]')).toBeVisible();
  });

  test('3. Guidelines 2.1(b) & 3.1.1: iOS WebView StoreKit IAP Bridge & Mobile Viewport Bounds', async ({ page }) => {
    await page.addInitScript(() => {
      const win = window as unknown as {
        __iapMessages: string[];
        ReactNativeWebView: { postMessage: (msg: string) => void };
      };
      win.__iapMessages = [];
      win.ReactNativeWebView = {
        postMessage(msg: string) {
          win.__iapMessages.push(msg);
        },
      };
    });

    await openHydratedLogin(page);
    await page.locator('#login-email').fill(REVIEWER_EMAIL);
    await page.locator('#login-password').fill(REVIEWER_PASSWORD);
    await page.locator('#login-submit-button').click();
    await page.waitForURL('**/dashboard', { timeout: 15000, waitUntil: 'domcontentloaded' });

    await expect(page.locator('#ios-restore-guidance')).toBeVisible();
    await expect(page.locator('#auto-renewal-terms')).toContainText('Apple ID');

    const monthlyBtn = page.locator('#subscribe-button-monthly');
    await monthlyBtn.scrollIntoViewIfNeeded();
    await monthlyBtn.click();

    await expect
      .poll(
        async () =>
          page.evaluate(() => (window as unknown as { __iapMessages: string[] }).__iapMessages.length),
        { timeout: 6000 }
      )
      .toBe(1);

    const bridgeMessages = await page.evaluate(
      () => (window as unknown as { __iapMessages: string[] }).__iapMessages
    );
    const parsed = JSON.parse(bridgeMessages[0]) as { type: string; plan: string };
    expect(parsed.type).toBe('PURCHASE');
    expect(parsed.plan).toBe('monthly');

    await page.evaluate(() => {
      window.postMessage(
        JSON.stringify({ type: 'PURCHASE_RESULT', success: false, plan: 'monthly', error: 'Purchase cancelled.' }),
        '*'
      );
    });
    await expect(page.locator('#plan-card-monthly')).toContainText('Purchase cancelled.');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow).toBe(false);
  });

  test('4. Guideline 5.1.1(v): Self-Serve Sign Up, In-App Account Deletion & Deleted Re-SignIn Block', async ({ page }) => {
    const qaEmail = `qa.delete.${Date.now()}@fluxfox.test`;

    await openHydratedLogin(page);
    await page.locator('#tab-signup').click();
    await page.locator('#login-fullname').fill('QA Delete Tester');
    await page.locator('#login-email').fill(qaEmail);
    await page.locator('#login-password').fill('DeleteTest99!');
    await page.locator('#login-submit-button').click();
    await page.waitForURL('**/dashboard', { timeout: 15000, waitUntil: 'domcontentloaded' });

    await page.locator('#header-delete-account-link').click();
    await page.waitForURL('**/account/delete', { timeout: 10000, waitUntil: 'domcontentloaded' });

    await expect(page.locator('#confirm-permanent-delete-button')).toBeDisabled();
    await page.locator('#confirm-delete-checkbox').check();
    await expect(page.locator('#confirm-permanent-delete-button')).toBeEnabled();
    await page.locator('#confirm-permanent-delete-button').click();

    await expect(page.locator('#account-deleted-confirmation')).toBeVisible();
    await page.waitForURL('**/login?deleted=1', { timeout: 10000, waitUntil: 'domcontentloaded' });
    await expect(page.locator('#account-deleted-banner')).toBeVisible();

    await page.locator('#login-email').fill(qaEmail);
    await page.locator('#login-password').fill('DeleteTest99!');
    await page.locator('#login-submit-button').click();
    await expect(page.locator('#login-error-alert')).toContainText(/permanently deleted/i, { timeout: 10000 });
  });
});
