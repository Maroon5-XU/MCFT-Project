import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { ProgramCompliance, ProgramComplianceResponse } from '@mcft/shared';
import { apiError } from '../../test/fakeApi';
import { IDS, referenceHandler } from '../../test/fixtures';
import { renderRoute } from '../../test/renderRoute';

const program = {
  id: IDS.program,
  title: 'Lockout/Tagout Safety',
  provider: 'MCFT Technical Training',
  training_type: 'Safety',
};

const OPTIONAL_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

const summary: ProgramCompliance[] = [
  {
    program,
    requirements: [{ department: 'Technical Services', position: null }],
    required: 25,
    counts: { completed: 21, in_progress: 2, pending_verification: 0, missing: 2 },
    completion_rate: 0.84,
    completed_by: 21,
  },
  {
    program: { ...program, id: OPTIONAL_ID, title: 'Combi Oven Fundamentals' },
    requirements: [],
    required: 0,
    counts: { completed: 0, in_progress: 0, pending_verification: 0, missing: 0 },
    completion_rate: null,
    completed_by: 3,
  },
];

function detail(overrides: Partial<ProgramComplianceResponse> = {}): ProgramComplianceResponse {
  return {
    program: { ...program, description: 'Isolating equipment before service.' },
    requirements: summary[0]?.requirements ?? [],
    data: [
      {
        employee: {
          id: IDS.colleague,
          employee_no: 'T-1024',
          name: 'Marvin Salvador',
          department: { id: IDS.department, name: 'Technical Services' },
          position: 'Service Technician',
        },
        status: 'missing',
        record: null,
      },
      {
        employee: {
          id: IDS.employee,
          employee_no: 'T-1010',
          name: 'Emmanuel Tolentino',
          department: { id: IDS.department, name: 'Technical Services' },
          position: 'Senior Service Technician',
        },
        status: 'pending_verification',
        record: {
          id: 'record-1',
          status: 'completed',
          started_on: null,
          completed_on: '2026-11-07',
          verification_status: 'pending',
        },
      },
    ],
    meta: {
      total: 2,
      page: 1,
      page_size: 25,
      counts: { completed: 21, in_progress: 2, pending_verification: 1, missing: 1 },
    },
    ...overrides,
  };
}

function trainingApi(programBody: ProgramComplianceResponse | null = detail()) {
  const requests: string[] = [];
  const handler = (request: { method: string; path: string }) => {
    requests.push(request.path);
    if (request.path.startsWith('/reports/training-compliance')) {
      return { status: 200, body: { data: summary } };
    }
    if (request.path.startsWith(`/training/${IDS.program}/compliance`)) {
      return programBody
        ? { status: 200, body: programBody }
        : apiError(404, 'NOT_FOUND', 'The requested training program was not found.');
    }
    return referenceHandler(request);
  };
  return { handler, requests };
}

describe('training compliance', () => {
  it('lists programs with a labelled compliance bar and who they are required for', async () => {
    const { handler } = trainingApi();
    await renderRoute('/training', { role: 'hr', api: handler });
    const table = await screen.findByRole('table');

    const required = within(table).getByRole('row', { name: /Lockout\/Tagout Safety/ });
    expect(within(required).getByText('Technical Services')).toBeInTheDocument();
    expect(
      within(required).getByRole('img', {
        name: 'Lockout/Tagout Safety compliance: Completed 21 (84%), In progress 2 (8%), Awaiting review 0 (0%), Not started 2 (8%)',
      }),
    ).toBeInTheDocument();
    expect(within(required).getByText(/21 of 25 completed \(84%\)/)).toBeInTheDocument();
    expect(
      within(required).getByRole('link', { name: 'View people for Lockout/Tagout Safety' }),
    ).toHaveAttribute('href', `/training/${IDS.program}`);

    const optional = within(table).getByRole('row', { name: /Combi Oven Fundamentals/ });
    expect(within(optional).getByText('Optional')).toBeInTheDocument();
    expect(within(optional).getByText('Not required')).toBeInTheDocument();
    expect(within(optional).getByText('3 people')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Compliance status' })).toBeInTheDocument();
  });

  it('shows who still needs a program, with status tabs and the record behind each row', async () => {
    const { handler, requests } = trainingApi();
    const { router } = await renderRoute(`/training/${IDS.program}`, { role: 'hr', api: handler });
    expect(await screen.findByRole('heading', { name: 'Lockout/Tagout Safety' })).toBeVisible();

    const table = await screen.findByRole('table');
    const missing = within(table).getByRole('row', { name: /Marvin Salvador/ });
    expect(within(missing).getByText('Not started')).toBeInTheDocument();
    expect(within(missing).getByText('No record')).toBeInTheDocument();
    const pending = within(table).getByRole('row', { name: /Emmanuel Tolentino/ });
    expect(within(pending).getByText('Awaiting review')).toBeInTheDocument();
    expect(within(pending).getByText('Waiting for review')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'All 25' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Not started 1' }));
    await waitFor(() => expect(router.state.location.search).toBe('?status=missing'));
    await waitFor(() => expect(requests.at(-1)).toContain('status=missing'));
  });

  it('shows the not-found page for an unknown or malformed program', async () => {
    const { handler } = trainingApi(null);
    const { unmount } = await renderRoute(`/training/${IDS.program}`, {
      role: 'hr',
      api: handler,
    });
    expect(await screen.findByText("We couldn't find that page")).toBeInTheDocument();
    unmount();

    await renderRoute('/training/not-a-program', { role: 'hr', api: handler });
    expect(screen.getByText("We couldn't find that page")).toBeInTheDocument();
  });
});
