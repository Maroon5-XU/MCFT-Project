import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { ProfileCompletenessResponse } from '@mcft/shared';
import { IDS, referenceHandler } from '../../test/fixtures';
import { renderRoute } from '../../test/renderRoute';

function report(overrides: Partial<ProfileCompletenessResponse> = {}): ProfileCompletenessResponse {
  return {
    data: [
      {
        employee: {
          id: IDS.employee,
          employee_no: 'T-1010',
          name: 'Emmanuel Tolentino',
          department: { id: IDS.department, name: 'Technical Services' },
          position: 'Senior Service Technician',
        },
        score: 0.5,
        checks: {
          has_location: false,
          has_verified_skill: true,
          required_training_complete: false,
          no_expired_certifications: true,
        },
      },
    ],
    meta: {
      total: 1,
      page: 1,
      page_size: 25,
      summary: {
        employees: 40,
        complete: 22,
        average: 0.86,
        failing: {
          has_location: 3,
          has_verified_skill: 2,
          required_training_complete: 12,
          no_expired_certifications: 4,
        },
      },
    },
    ...overrides,
  };
}

function completenessApi(body: ProfileCompletenessResponse = report()) {
  const requests: string[] = [];
  const handler = (request: { method: string; path: string }) => {
    if (request.path.startsWith('/reports/profile-completeness')) {
      requests.push(request.path);
      return { status: 200, body };
    }
    return referenceHandler(request);
  };
  return { handler, requests };
}

describe('profile completeness report', () => {
  it('shows the average, complete profiles and each check per employee', async () => {
    const { handler } = completenessApi();
    await renderRoute('/reports', { role: 'hr', api: handler });
    const table = await screen.findByRole('table');

    expect(screen.getByText('86%')).toBeInTheDocument();
    expect(screen.getByText(/22 of 40 profiles complete/)).toBeInTheDocument();

    const row = within(table).getByRole('row', { name: /Emmanuel Tolentino/ });
    const cells = within(row).getAllByRole('cell');
    expect(cells[1]).toHaveTextContent('50%');
    expect(cells[2]).toHaveTextContent('Missing');
    expect(cells[3]).toHaveTextContent('Passed');
    expect(cells[4]).toHaveTextContent('Missing');
    expect(cells[5]).toHaveTextContent('Passed');
  });

  it('filters to one failing check from its summary tile, and back', async () => {
    const { handler, requests } = completenessApi();
    const { router } = await renderRoute('/reports', { role: 'hr', api: handler });
    await screen.findByRole('table');

    const tile = screen.getByRole('button', { name: /12 required training not done/i });
    expect(tile).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(tile);
    await waitFor(() =>
      expect(router.state.location.search).toBe('?failing=required_training_complete'),
    );
    await waitFor(() => expect(requests.at(-1)).toContain('failing=required_training_complete'));
    expect(screen.getByRole('button', { name: /12 required training not done/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await userEvent.click(screen.getByRole('button', { name: /12 required training not done/i }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('hides complete profiles on request and sorts by name', async () => {
    const { handler, requests } = completenessApi();
    const { router } = await renderRoute('/reports', { role: 'hr', api: handler });
    await screen.findByRole('table');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Only incomplete profiles' }));
    await waitFor(() => expect(router.state.location.search).toBe('?incomplete=true'));
    await userEvent.click(screen.getByRole('button', { name: /employee/i }));
    await waitFor(() => expect(requests.at(-1)).toContain('incomplete=true'));
    await waitFor(() => expect(requests.at(-1)).toContain('sort=name'));
  });

  it('says so when every profile passes the chosen check', async () => {
    const { handler } = completenessApi(report({ data: [] }));
    await renderRoute('/reports?failing=has_location', { role: 'hr', api: handler });
    expect(await screen.findByText('Every profile in view passes this check.')).toBeVisible();
  });
});
