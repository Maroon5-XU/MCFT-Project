import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { EmployeeSummary } from '@mcft/shared';
import { IDS, referenceHandler, sampleSummary } from '../../test/fixtures';
import { formatDate } from '../../lib/format';
import { renderRoute } from '../../test/renderRoute';

function page(data: EmployeeSummary[], total = data.length) {
  return { status: 200, body: { data, meta: { total, page: 1, page_size: 25 } } };
}

function employeesApi(data: EmployeeSummary[] = [sampleSummary()]) {
  const requests: string[] = [];
  const handler = (request: { method: string; path: string }) => {
    if (request.method === 'GET' && request.path.startsWith('/employees?')) {
      requests.push(request.path);
      const q = new URLSearchParams(request.path.split('?')[1]).get('q');
      return page(q === 'nobody' ? [] : data);
    }
    return referenceHandler(request);
  };
  return { handler, requests };
}

describe('employee directory', () => {
  it('lists employees with links to their profiles', async () => {
    const { handler } = employeesApi();
    await renderRoute('/employees', { role: 'hr', api: handler });
    const table = await screen.findByRole('table');

    expect(within(table).getByRole('link', { name: 'Emmanuel Tolentino' })).toHaveAttribute(
      'href',
      '/employees/11111111-1111-4111-8111-111111111111',
    );
    expect(within(table).getByText('Technical Services')).toBeInTheDocument();
    expect(screen.getByText('1–1 of 1 employees')).toBeInTheDocument();
  });

  it('searches once typing pauses and keeps the search in the URL', async () => {
    const { handler, requests } = employeesApi();
    const { router } = await renderRoute('/employees', { role: 'hr', api: handler });
    await screen.findByRole('table');

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'tolen');
    await waitFor(() => expect(router.state.location.search).toBe('?q=tolen'));
    await waitFor(() => expect(requests.at(-1)).toContain('q=tolen'));
    // One request for the first load and one for the finished search, not one per key.
    expect(requests.filter((path) => path.includes('q='))).toHaveLength(1);
  });

  it('sorts by a column and announces the order', async () => {
    const { handler, requests } = employeesApi();
    await renderRoute('/employees', { role: 'hr', api: handler });
    await screen.findByRole('table');

    await userEvent.click(screen.getByRole('button', { name: /department/i }));
    await waitFor(() => expect(requests.at(-1)).toContain('sort=department'));
    expect(screen.getByRole('columnheader', { name: /department/i })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
  });

  it('offers to clear filters when nothing matches', async () => {
    const { handler } = employeesApi();
    await renderRoute('/employees?q=nobody', { role: 'hr', api: handler });

    expect(await screen.findByText('No employees match these filters')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
  });

  it('lets HR add employees but not managers', async () => {
    const hr = employeesApi();
    const { unmount } = await renderRoute('/employees', { role: 'hr', api: hr.handler });
    expect(await screen.findByRole('button', { name: 'Add employee' })).toBeInTheDocument();
    unmount();

    const manager = employeesApi();
    await renderRoute('/employees', { role: 'manager', api: manager.handler });
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: 'Add employee' })).not.toBeInTheDocument();
  });

  it('opens the add form straight away from the dashboard shortcut', async () => {
    const { handler } = employeesApi();
    await renderRoute('/employees?new=1', { role: 'hr', api: handler });

    expect(await screen.findByRole('dialog', { name: 'Add employee' })).toBeInTheDocument();
  });

  it('refills the search box when the top bar search changes the URL', async () => {
    const { handler } = employeesApi();
    await renderRoute('/employees', { role: 'hr', api: handler });
    await screen.findByRole('table');

    const topSearch = screen.getByRole('searchbox', { name: /search employees by name/i });
    await userEvent.type(topSearch, 'maria{Enter}');
    await waitFor(() =>
      expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('maria'),
    );
  });

  it('finds people by verified skill level and valid certificate, showing what matched', async () => {
    const match = sampleSummary({
      matches: {
        skill: { name: 'Refrigeration repair', level_rank: 4, level_name: 'Advanced' },
        certification: {
          name: 'TESDA NC II',
          expires_on: '2027-03-31',
          validity_status: 'expiring',
        },
      },
    });
    const { handler, requests } = employeesApi([match]);
    const { router } = await renderRoute('/employees', { role: 'hr', api: handler });
    await screen.findByRole('table');

    const toggle = screen.getByRole('button', { name: 'Find by qualification' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const level = screen.getByRole('combobox', { name: 'Minimum level' });
    expect(level).toBeDisabled();
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Skill' }),
      'Refrigeration repair',
    );
    expect(level).toBeEnabled();
    await userEvent.selectOptions(level, '3 · Proficient or higher');
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Certification' }),
      'TESDA NC II',
    );
    expect(screen.getByRole('combobox', { name: 'Certificate status' })).toHaveDisplayValue(
      'Valid',
    );

    await waitFor(() =>
      expect(router.state.location.search).toBe(
        `?skill_id=${IDS.skill}&min_level=3&certification_type_id=${IDS.certType}`,
      ),
    );
    await waitFor(() =>
      expect(requests.at(-1)).toContain(
        `skill_id=${IDS.skill}&min_level=3&certification_type_id=${IDS.certType}`,
      ),
    );

    const table = await screen.findByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Skill level' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Certificate' })).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: 'Profile' })).not.toBeInTheDocument();
    expect(within(table).getByText('Level 4')).toBeInTheDocument();
    expect(within(table).getByText('Expiring')).toBeInTheDocument();
    expect(within(table).getByText(`Expires ${formatDate('2027-03-31')}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /find by qualification 2 active/i })).toBeVisible();
  });

  it('opens the finder from a shared link and clears only the qualifications', async () => {
    const { handler, requests } = employeesApi();
    const { router } = await renderRoute(
      `/employees?q=tol&missing_training_id=${IDS.program}&cert_status=expired`,
      { role: 'hr', api: handler },
    );
    await screen.findByRole('table');

    expect(screen.getByRole('button', { name: /find by qualification/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('combobox', { name: 'Missing required training' })).toHaveDisplayValue(
      'Lockout/Tagout Safety',
    );
    expect(screen.getByRole('combobox', { name: 'Certificate status' })).toHaveDisplayValue(
      'Expired',
    );
    expect(requests.at(-1)).toContain('cert_status=expired');
    // No match columns for "missing" or status-only searches: there is no record to show.
    expect(screen.getByRole('columnheader', { name: 'Profile' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Clear qualifications' }));
    await waitFor(() => expect(router.state.location.search).toBe('?q=tol'));
  });

  it('explains an empty qualification search', async () => {
    const { handler } = employeesApi([]);
    await renderRoute(`/employees?skill_id=${IDS.skill}&min_level=5`, {
      role: 'hr',
      api: handler,
    });

    expect(await screen.findByText('No employees match these filters')).toBeInTheDocument();
    expect(
      screen.getByText(/nobody in view has all of these verified qualifications/i),
    ).toBeVisible();
  });
});
