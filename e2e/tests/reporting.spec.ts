import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

/*
 * Phase 5 acceptance: the finder answers "who has refrigerant handling at level 3 or above
 * with a valid certificate in Luzon", and the matrix and compliance screens lead to people.
 */

const HR = 'maricel.gatchalian@example.com';

test('finds qualified employees by skill level, valid certificate and location', async ({
  browser,
}) => {
  const page = await signIn(browser, HR);
  await page.goto('/employees');

  await page.getByRole('button', { name: 'Find by qualification' }).click();
  await page.getByRole('combobox', { name: 'Skill', exact: true }).selectOption({
    label: 'Refrigerant Handling',
  });
  await page.getByRole('combobox', { name: 'Minimum level' }).selectOption('3');
  await page.getByRole('combobox', { name: 'Certification', exact: true }).selectOption({
    label: 'EPA Universal Refrigerant Handling',
  });
  const results = page.waitForResponse(
    (response) =>
      /\/api\/v1\/employees\?/.test(response.url()) &&
      ['skill_id', 'min_level', 'certification_type_id', 'location_id'].every((key) =>
        response.url().includes(`${key}=`),
      ),
  );
  await page.getByRole('combobox', { name: 'Location' }).selectOption({ label: 'Luzon' });
  await results;

  await expect(page).toHaveURL(/certification_type_id=.*location_id=/);
  // The previous page of results stays on screen, marked busy, until the new one arrives.
  await expect(page.getByRole('region', { name: 'Employees table' })).toHaveAttribute(
    'aria-busy',
    'false',
  );
  const table = page.getByRole('table');
  await expect(table.getByRole('columnheader', { name: 'Skill level' })).toBeVisible();
  for (const name of ['Arnel Pascual', 'Bryan Quiambao']) {
    await expect(table.getByRole('link', { name })).toBeVisible();
  }
  const rows = table.locator('tbody tr');
  const count = await rows.count();
  for (let index = 0; index < count; index += 1) {
    const row = rows.nth(index);
    await expect(row).toContainText('Luzon');
    await expect(row).toContainText(/Level [345]/);
  }

  // The filtered list survives a reload: it lives in the URL.
  await page.reload();
  await expect(page.getByRole('button', { name: /Find by qualification 2 active/ })).toBeVisible();
  await expect(page.getByRole('table').locator('tbody tr')).toHaveCount(count);
});

test('the skills matrix links a skill to everyone who holds it', async ({ browser }) => {
  const page = await signIn(browser, HR);
  await page.goto('/skills-matrix');
  const matrix = page.getByRole('table');
  await expect(matrix.getByRole('columnheader', { name: 'Refrigeration' })).toBeVisible();

  await matrix.getByRole('link', { name: 'Refrigerant Handling' }).click();
  await expect(page).toHaveURL(/\/employees\?skill_id=/);
  await expect(page.getByRole('combobox', { name: 'Skill', exact: true })).toHaveValue(/.+/);
  await expect(page.getByRole('columnheader', { name: 'Skill level' })).toBeVisible();
});

test('training compliance lists who still needs a required program', async ({ browser }) => {
  const page = await signIn(browser, HR);
  await page.goto('/training');
  await page.getByRole('link', { name: 'View people for Lockout/Tagout Safety' }).click();

  await expect(page.getByRole('heading', { name: 'Lockout/Tagout Safety' })).toBeVisible();
  await page.getByRole('button', { name: /^Not started \d+$/ }).click();
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows.first()).toContainText('Not started');
  await expect(page).toHaveURL(/status=missing/);
});
