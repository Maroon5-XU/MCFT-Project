import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AppRole } from '@mcft/shared';
import { fakeMe } from '../../test/fakeAuth';
import { renderRoute } from '../../test/renderRoute';

const SECTIONS = [
  'Employees',
  'Skills Matrix',
  'Verifications',
  'Certifications',
  'Training',
  'Reports',
];

function navLinkNames(): string[] {
  const nav = screen.getByRole('navigation', { name: 'Main' });
  return within(nav)
    .getAllByRole('link')
    .map((link) => link.getAttribute('aria-label') ?? '')
    .filter((name) => name !== 'MCFT home');
}

describe('navigation by role', () => {
  const expected: Record<AppRole, string[]> = {
    employee: ['Dashboard', 'My Profile'],
    manager: ['Dashboard', 'My Profile', ...SECTIONS],
    hr: ['Dashboard', 'My Profile', ...SECTIONS, 'Settings'],
    admin: ['Dashboard', ...SECTIONS, 'Settings'],
  };

  it.each(Object.entries(expected))('shows %s only their own links', async (role, links) => {
    await renderRoute('/', { role: role as AppRole });
    expect(navLinkNames()).toEqual(links);
  });

  it('hides My Profile from staff whose sign-in has no employee record', async () => {
    await renderRoute('/', { role: 'hr', me: fakeMe('hr', { employee: null }) });
    expect(navLinkNames()).not.toContain('My Profile');
  });

  it('hides the employee search from employees', async () => {
    await renderRoute('/', { role: 'employee' });
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it.each([
    ['employee', '/employees'],
    ['employee', '/settings'],
    ['manager', '/settings'],
    ['manager', '/settings/departments'],
    ['hr', '/settings/departments'],
  ] as const)('blocks %s from %s', async (role, path) => {
    await renderRoute(path, { role });
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
  });

  it('lists only the training lists for HR in settings', async () => {
    await renderRoute('/settings', { role: 'hr' });
    const list = within(screen.getByRole('main')).getByRole('list');
    expect(
      within(list)
        .getAllByRole('link')
        .map((link) => link.firstChild?.textContent),
    ).toEqual(['Training types', 'Training programs', 'Training requirements']);
  });

  it('lists all ten reference lists for an admin', async () => {
    await renderRoute('/settings', { role: 'admin' });
    const list = within(screen.getByRole('main')).getByRole('list');
    expect(within(list).getAllByRole('link')).toHaveLength(10);
  });
});
