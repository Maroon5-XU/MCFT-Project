import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../../test/renderRoute';

describe('app shell', () => {
  it('lists every section in the main navigation with an accessible name', async () => {
    await renderRoute('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });

    for (const name of [
      'Dashboard',
      'Employees',
      'Skills Matrix',
      'Verifications',
      'Certifications',
      'Training',
      'Reports',
      'Settings',
    ]) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('marks the current page in the navigation', async () => {
    await renderRoute('/certifications');
    const nav = screen.getByRole('navigation', { name: 'Main' });

    expect(within(nav).getByRole('link', { name: 'Certifications' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('shows the page title from the route in the header', async () => {
    await renderRoute('/training');
    expect(screen.getByRole('heading', { level: 1, name: 'Training' })).toBeInTheDocument();
  });

  it('offers a skip link to the main content', async () => {
    await renderRoute('/');
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });

  it('sends a header search to the employee directory with the query in the URL', async () => {
    const user = userEvent.setup();
    const { router } = await renderRoute('/');

    await user.type(
      screen.getByRole('searchbox', { name: /search employees/i }),
      '  Santos  {Enter}',
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/employees'));
    expect(router.state.location.search).toBe('?q=Santos');
  });

  it('shows a not-found page inside the shell for unknown URLs', async () => {
    await renderRoute('/does-not-exist');

    expect(screen.getByText("We couldn't find that page")).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });
});
