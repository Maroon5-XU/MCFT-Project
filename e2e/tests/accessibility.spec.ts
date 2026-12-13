import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './helpers';

/*
 * Phase 5 acceptance: axe reports no serious or critical WCAG 2.1 A/AA issues on any screen,
 * for each role, at desktop and phone widths, including the dialogs people work in.
 */

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoSeriousIssues(page: Page, label: string) {
  // Wait for skeletons to give way to content, so the scan sees the real screen.
  await expect(page.locator('[role="status"][aria-label^="Loading"]')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const serious = violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  const summary = serious.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.help}\n    ${violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(' '))
        .join('\n    ')}`,
  );
  expect(summary, `${label}\n${summary.join('\n')}`).toEqual([]);
}

const STAFF_SCREENS = [
  '/',
  '/profile',
  '/employees',
  '/employees?skill_id=00000000-0000-4000-8000-000000000000',
  '/skills-matrix',
  '/verifications',
  '/certifications',
  '/training',
  '/reports',
];

for (const viewport of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
]) {
  test.describe(`${viewport.name} (${viewport.width}px)`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('HR screens', async ({ signIn }) => {
      const page = await signIn('maricel.gatchalian@example.com');
      await page.setViewportSize(viewport);
      for (const path of [...STAFF_SCREENS, '/settings', '/settings/skills']) {
        await page.goto(path);
        await expectNoSeriousIssues(page, `HR ${path}`);
      }

      await page.goto('/training');
      await page.getByRole('link', { name: 'View people for Lockout/Tagout Safety' }).click();
      await expectNoSeriousIssues(page, 'HR program compliance');

      await page.goto('/employees?q=tolentino');
      await page.getByRole('link', { name: 'Emmanuel Tolentino' }).click();
      await expectNoSeriousIssues(page, 'HR employee profile');

      await page.goto('/employees?new=1');
      await expect(page.getByRole('dialog', { name: 'Add employee' })).toBeVisible();
      await expectNoSeriousIssues(page, 'HR add employee dialog');
    });

    test('manager review drawer', async ({ signIn }) => {
      const page = await signIn('paolo.dimaculangan@example.com');
      await page.setViewportSize(viewport);
      await page.goto('/verifications');
      const review = page.getByRole('button', { name: /^Review / }).first();
      if (await review.count()) {
        await review.click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await expectNoSeriousIssues(page, 'manager review drawer');
      }
    });

    test('employee screens', async ({ signIn }) => {
      const page = await signIn('emmanuel.tolentino@example.com');
      await page.setViewportSize(viewport);
      for (const path of ['/', '/profile']) {
        await page.goto(path);
        await expectNoSeriousIssues(page, `employee ${path}`);
      }
      await page.goto('/profile?add=skills');
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectNoSeriousIssues(page, 'employee add skill dialog');
    });

    test('sign-in page', async ({ page }) => {
      await page.goto('/login');
      await expectNoSeriousIssues(page, 'login');
    });
  });
}
