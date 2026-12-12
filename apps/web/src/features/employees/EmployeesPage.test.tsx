import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { EmployeeSummary } from '@mcft/shared';
import { referenceHandler, sampleSummary } from '../../test/fixtures';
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
});
