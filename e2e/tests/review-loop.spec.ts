import { expect, test, type Browser, type Page } from '@playwright/test';

/*
 * Phase 4 acceptance: an employee submits a skill, their manager asks for changes, the
 * employee resubmits, and the manager approves. Each person works in their own browser
 * context, as two people on two machines would.
 */

const PASSWORD = 'demo-password';
const EMPLOYEE = { email: 'emmanuel.tolentino@example.com', name: 'Emmanuel Tolentino' };
const MANAGER = { email: 'paolo.dimaculangan@example.com' };

async function signIn(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('main')).toBeVisible();
  return page;
}

function skillRow(page: Page, skill: string) {
  return page
    .getByRole('region', { name: /^Skills \(\d+\)$/ })
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: new RegExp(skill) }) });
}

async function openReview(page: Page, skill: string) {
  await page.goto('/verifications');
  await page.getByRole('button', { name: `Review ${skill} for ${EMPLOYEE.name}` }).click();
  return page.getByRole('dialog', { name: 'Review skill' });
}

test('submit, request changes, resubmit, approve', async ({ browser }) => {
  const employee = await signIn(browser, EMPLOYEE.email);
  const manager = await signIn(browser, MANAGER.email);

  // 1. The employee submits a skill they do not have yet.
  await employee.goto('/profile');
  await employee.getByRole('button', { name: 'Add a skill' }).click();
  const addDialog = employee.getByRole('dialog', { name: 'Add a skill' });
  const skillSelect = addDialog.getByRole('combobox', { name: /^Skill/ });
  await expect(skillSelect.locator('option').nth(1)).toBeAttached();
  const skill = (await skillSelect.locator('option:not([value=""])').first().textContent()) ?? '';
  expect(skill).not.toBe('');
  await skillSelect.selectOption({ label: skill });
  await addDialog.getByRole('combobox', { name: /Competency level/ }).selectOption({ index: 2 });
  await addDialog.getByRole('textbox', { name: /Notes/ }).fill('Did this on six service calls.');
  await addDialog.getByRole('button', { name: 'Send for review' }).click();
  await expect(employee.getByText('Skill sent for review.')).toBeVisible();
  await expect(skillRow(employee, skill)).toContainText('Pending review');

  // 2. The manager asks for changes, with a reason.
  let review = await openReview(manager, skill);
  await expect(review).toContainText('New submission');
  await expect(review).toContainText('Did this on six service calls.');
  await review.getByRole('radio', { name: 'Request changes' }).click();
  await review.getByRole('button', { name: 'Send back for changes' }).click();
  await expect(review.getByRole('textbox', { name: /Remarks/ })).toBeFocused();
  await review
    .getByRole('textbox', { name: /Remarks/ })
    .fill('Add the job order numbers for these calls.');
  await review.getByRole('button', { name: 'Send back for changes' }).click();
  await expect(
    manager.getByText(`Sent back for changes: ${EMPLOYEE.name}’s ${skill}.`),
  ).toBeVisible();

  // 3. The employee sees the request and resubmits.
  await employee.reload();
  const row = skillRow(employee, skill);
  await expect(row).toContainText('Changes requested');
  await expect(row).toContainText('Add the job order numbers for these calls.');
  await row.getByRole('button', { name: /Edit/ }).click();
  const editDialog = employee.getByRole('dialog', { name: `Edit ${skill}` });
  await expect(editDialog).toContainText('asked for changes');
  await editDialog
    .getByRole('textbox', { name: /Notes/ })
    .fill('Did this on six service calls: JO-1182, JO-1190, JO-1204, JO-1215, JO-1227, JO-1240.');
  await editDialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(employee.getByText('Skill resubmitted for review.')).toBeVisible();
  await expect(skillRow(employee, skill)).toContainText('Pending review');

  // 4. The manager approves the resubmission.
  review = await openReview(manager, skill);
  await expect(review).toContainText('asked for changes');
  await expect(review).toContainText('JO-1240');
  await review.getByRole('button', { name: 'Approve' }).click();
  await expect(manager.getByText(`Approved ${EMPLOYEE.name}’s ${skill}.`)).toBeVisible();

  // 5. The skill now counts as verified on the employee's profile.
  await employee.reload();
  await expect(skillRow(employee, skill)).toContainText('Verified');
});

test('a manager never sees their own submissions in the queue', async ({ browser }) => {
  const manager = await signIn(browser, MANAGER.email);
  await manager.goto('/profile');
  await manager.getByRole('button', { name: 'Add a skill' }).click();
  const dialog = manager.getByRole('dialog', { name: 'Add a skill' });
  const skillSelect = dialog.getByRole('combobox', { name: /^Skill/ });
  await expect(skillSelect.locator('option').nth(1)).toBeAttached();
  const skill = (await skillSelect.locator('option:not([value=""])').first().textContent()) ?? '';
  await skillSelect.selectOption({ label: skill });
  await dialog.getByRole('combobox', { name: /Competency level/ }).selectOption({ index: 1 });
  await dialog.getByRole('button', { name: 'Send for review' }).click();
  await expect(manager.getByText('Skill sent for review.')).toBeVisible();

  await manager.goto('/verifications?q=Dimaculangan');
  await expect(manager.getByText('No submissions match these filters')).toBeVisible();
});
