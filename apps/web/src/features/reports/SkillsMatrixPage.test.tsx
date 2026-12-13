import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { SkillsMatrixResponse } from '@mcft/shared';
import { IDS, referenceHandler } from '../../test/fixtures';
import { renderRoute } from '../../test/renderRoute';

const FORKLIFT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function report(overrides: Partial<SkillsMatrixResponse> = {}): SkillsMatrixResponse {
  return {
    skills: [
      {
        id: IDS.skill,
        name: 'Refrigeration repair',
        category: { id: IDS.skillCategory, name: 'Technical' },
        holders: 1,
        proficient: 1,
      },
      {
        id: FORKLIFT,
        name: 'Forklift operation',
        category: { id: IDS.skillCategory, name: 'Technical' },
        holders: 0,
        proficient: 0,
      },
    ],
    levels: [
      { rank: 1, name: 'Awareness' },
      { rank: 2, name: 'Basic' },
      { rank: 3, name: 'Proficient' },
      { rank: 4, name: 'Advanced' },
      { rank: 5, name: 'Expert' },
    ],
    data: [
      {
        employee: {
          id: IDS.employee,
          employee_no: 'T-1010',
          name: 'Emmanuel Tolentino',
          department: { id: IDS.department, name: 'Technical Services' },
          position: 'Senior Service Technician',
        },
        levels: { [IDS.skill]: 4 },
      },
    ],
    meta: { total: 1, page: 1, page_size: 50 },
    ...overrides,
  };
}

function matrixApi(body: SkillsMatrixResponse = report()) {
  const requests: string[] = [];
  const handler = (request: { method: string; path: string }) => {
    if (request.path.startsWith('/reports/skills-matrix')) {
      requests.push(request.path);
      return { status: 200, body };
    }
    return referenceHandler(request);
  };
  return { handler, requests };
}

describe('skills matrix', () => {
  it('shows verified levels as numbers under their skill, with a legend and totals', async () => {
    const { handler } = matrixApi();
    await renderRoute('/skills-matrix', { role: 'hr', api: handler });
    const table = await screen.findByRole('table');

    expect(within(table).getByRole('columnheader', { name: 'Technical' })).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Refrigeration repair' })).toHaveAttribute(
      'href',
      `/employees?skill_id=${IDS.skill}`,
    );
    const row = within(table).getByRole('row', { name: /Emmanuel Tolentino/ });
    const cells = within(row).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('4 Advanced');
    expect(cells[1]).toHaveTextContent('None');
    const totals = within(table).getByRole('row', { name: /holders/i });
    expect(within(totals).getAllByRole('cell')[0]).toHaveTextContent('11 at level 3 or above');

    const legend = screen.getByRole('list', { name: 'Competency levels' });
    expect(within(legend).getAllByRole('listitem')).toHaveLength(6);
  });

  it('filters by skill category through the URL', async () => {
    const { handler, requests } = matrixApi();
    const { router } = await renderRoute('/skills-matrix', { role: 'hr', api: handler });
    await screen.findByRole('table');

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Skill category' }),
      'Technical',
    );
    await waitFor(() =>
      expect(router.state.location.search).toBe(`?skill_category_id=${IDS.skillCategory}`),
    );
    await waitFor(() =>
      expect(requests.at(-1)).toContain(`skill_category_id=${IDS.skillCategory}`),
    );
  });

  it('explains an empty category', async () => {
    const { handler } = matrixApi(report({ skills: [] }));
    await renderRoute(`/skills-matrix?skill_category_id=${IDS.skillCategory}`, {
      role: 'hr',
      api: handler,
    });
    expect(await screen.findByText('No active skills in this category')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });

  it('is not offered to employees', async () => {
    await renderRoute('/skills-matrix', { role: 'employee', api: referenceHandler });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Skills Matrix' })).not.toBeInTheDocument();
  });
});
