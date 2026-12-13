import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';

export const PASSWORD = 'demo-password';

interface Fixtures {
  /**
   * Signs in through the real login form in a browser context of its own, as a person on their
   * own machine would. Every context opened this way is closed when the test ends.
   */
  signIn: (email: string) => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  signIn: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (email) => {
      const context = await browser.newContext();
      contexts.push(context);
      const page = await context.newPage();
      await page.goto('/login');
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page.getByRole('main')).toBeVisible();
      return page;
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
});

export { expect };
