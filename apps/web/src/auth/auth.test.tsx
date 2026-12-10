import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { apiError } from '../test/fakeApi';
import { fakeMe } from '../test/fakeAuth';
import { renderRoute, renderRouteNow } from '../test/renderRoute';

describe('signing in', () => {
  it('sends signed-out visitors to the sign-in page and remembers where they were going', async () => {
    const { router } = await renderRoute('/settings/skills', { role: null });

    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toBe('?next=%2Fsettings%2Fskills');
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows a clear message for a wrong password', async () => {
    const user = userEvent.setup();
    await renderRoute('/login', { role: null });

    await user.type(screen.getByLabelText('Email'), 'hr@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The email or password is incorrect.',
    );
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');
  });

  it('asks for both fields before contacting the server', async () => {
    const user = userEvent.setup();
    const { authClient } = await renderRoute('/login', { role: null });

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Enter your email and password.');
    expect(authClient.signInWithPassword).not.toHaveBeenCalled();
  });

  it('signs in and continues to the page the user asked for', async () => {
    const user = userEvent.setup();
    const { router } = await renderRoute('/login?next=%2Fsettings', {
      role: null,
      me: fakeMe('admin'),
    });
    await user.type(screen.getByLabelText('Email'), 'admin@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'));
  });

  it('never redirects off-site after signing in', async () => {
    const { router } = await renderRoute('/login?next=https%3A%2F%2Fevil.example', {
      role: 'admin',
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('lets the user reveal the password they typed', async () => {
    const user = userEvent.setup();
    await renderRoute('/login', { role: null });
    const toggle = screen.getByRole('button', { name: 'Show password' });

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
  });
});

describe('account states', () => {
  it('explains when a signed-in user has no account in this system', async () => {
    const user = userEvent.setup();
    const { router } = renderRouteNow('/', {
      role: 'employee',
      api: (request) =>
        request.path === '/me' ? apiError(403, 'FORBIDDEN', 'No access.') : undefined,
      me: undefined,
    });

    expect(await screen.findByText('Your account is not set up yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });

  it('offers a retry when the profile cannot be loaded', async () => {
    renderRouteNow('/', {
      role: 'employee',
      me: undefined,
      api: (request) =>
        request.path === '/me' ? apiError(500, 'INTERNAL_ERROR', 'Server unavailable.') : undefined,
    });

    // One automatic retry happens first, about a second later.
    expect(
      await screen.findByText('We could not load your account', {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('shows who is signed in and signs them out', async () => {
    const user = userEvent.setup();
    const { router } = await renderRoute('/', { role: 'hr' });
    const header = screen.getByRole('banner');

    expect(within(header).getByText('Emmanuel Tolentino')).toBeInTheDocument();
    expect(within(header).getByText('HR')).toBeInTheDocument();

    await user.click(within(header).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });
});
