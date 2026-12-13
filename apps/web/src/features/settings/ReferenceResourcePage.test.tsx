import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { apiError } from '../../test/fakeApi';
import { renderRoute, renderRouteNow } from '../../test/renderRoute';

const OPS = {
  id: '11111111-1111-4111-8111-111111111111',
  code: 'OPS',
  name: 'Operations',
  is_active: true,
  version: 1,
  created_at: '2026-12-10T00:00:00Z',
  updated_at: '2026-12-10T00:00:00Z',
};
const TECH = {
  ...OPS,
  id: '22222222-2222-4222-8222-222222222222',
  code: 'TECH',
  name: 'Technical Services',
};

function list(rows: unknown[]) {
  return { status: 200, body: { data: rows, meta: { total: rows.length } } };
}

describe('reference list screen', () => {
  it('shows a loading state, then the rows', async () => {
    renderRouteNow('/settings/departments', {
      api: (req) => (req.path === '/departments' ? list([OPS, TECH]) : undefined),
    });

    expect(await screen.findByRole('status', { name: 'Loading departments' })).toBeInTheDocument();
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'Departments (2)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Technical Services' })).toBeInTheDocument();
  });

  it('shows an empty state with a way to add the first row', async () => {
    await renderRoute('/settings/positions', {
      api: (req) => (req.path === '/positions' ? list([]) : undefined),
    });
    expect(await screen.findByText('No active positions')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Add position' })).toHaveLength(2);
  });

  it('shows an error with a retry', async () => {
    let calls = 0;
    await renderRoute('/settings/departments', {
      api: (req) => {
        if (req.path !== '/departments') return undefined;
        calls += 1;
        return calls === 1 ? apiError(500, 'INTERNAL_ERROR', 'Server unavailable.') : list([OPS]);
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText('Could not load departments')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('validates, creates a row and announces it', async () => {
    const user = userEvent.setup();
    const posted: unknown[] = [];
    await renderRoute('/settings/departments', {
      api: (req) => {
        if (req.path === '/departments' && req.method === 'GET') return list([OPS]);
        if (req.path === '/departments' && req.method === 'POST') {
          posted.push(req.body);
          return {
            status: 201,
            body: { data: { ...OPS, id: 'new', code: 'QA', name: 'Quality' } },
          };
        }
        return undefined;
      },
    });
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Add department' }));
    const dialog = screen.getByRole('dialog', { name: 'Add department' });
    await user.click(within(dialog).getByRole('button', { name: 'Add department' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Check the highlighted fields.');
    expect(within(dialog).getByLabelText('Code')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByText('Enter a name.')).toBeInTheDocument();
    expect(posted).toHaveLength(0);

    await user.type(within(dialog).getByLabelText('Code'), 'qa');
    await user.type(within(dialog).getByLabelText('Name'), '  Quality ');
    await user.click(within(dialog).getByRole('button', { name: 'Add department' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(posted).toEqual([{ code: 'QA', name: 'Quality' }]);
    expect(screen.getByText('Quality added.')).toBeInTheDocument();
  });

  it('puts server validation errors on the right field', async () => {
    const user = userEvent.setup();
    await renderRoute('/settings/departments', {
      api: (req) => {
        if (req.method === 'GET' && req.path === '/departments') return list([OPS]);
        if (req.method === 'POST') {
          return apiError(422, 'VALIDATION_FAILED', 'Required fields are missing or invalid.', [
            { field: 'name', issue: 'Name is reserved.' },
          ]);
        }
        return undefined;
      },
    });
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Add department' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Code'), 'QA');
    await user.type(within(dialog).getByLabelText('Name'), 'Quality');
    await user.click(within(dialog).getByRole('button', { name: 'Add department' }));

    expect(await within(dialog).findByText('Name is reserved.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
  });

  it('recovers from an edit conflict by loading the other person’s changes', async () => {
    const user = userEvent.setup();
    const latest = { ...OPS, name: 'Field Operations', version: 2 };
    const patches: { ifMatch: string | null; body: unknown }[] = [];
    await renderRoute('/settings/departments', {
      api: (req) => {
        if (req.method === 'GET' && req.path === '/departments') return list([OPS]);
        if (req.method === 'GET' && req.path === `/departments/${OPS.id}`) {
          return { status: 200, body: { data: latest }, headers: { ETag: '"2"' } };
        }
        if (req.method === 'PATCH') {
          patches.push({ ifMatch: req.headers.get('If-Match'), body: req.body });
          return patches.length === 1
            ? apiError(409, 'CONFLICT', 'Someone else changed this department after you opened it.')
            : { status: 200, body: { data: { ...latest, name: 'Ops North', version: 3 } } };
        }
        return undefined;
      },
    });
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Edit Operations' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit department' });
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Ops North');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/changed this department/);
    await user.click(within(dialog).getByRole('button', { name: 'Load their changes' }));
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Name')).toHaveValue('Field Operations'),
    );

    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Ops North');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(patches).toEqual([
      { ifMatch: '"1"', body: { name: 'Ops North' } },
      { ifMatch: '"2"', body: { name: 'Ops North' } },
    ]);
  });

  it('hides a deactivated row at once and restores it if the server refuses', async () => {
    const user = userEvent.setup();
    await renderRoute('/settings/departments', {
      api: (req) => {
        if (req.method === 'GET' && req.path === '/departments') return list([OPS, TECH]);
        if (req.method === 'PATCH') return apiError(409, 'CONFLICT', 'Reload and try again.');
        return undefined;
      },
    });
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Deactivate Operations' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Operations was not deactivated. Reload and try again.',
    );
    expect(screen.getByRole('button', { name: 'Edit Operations' })).toBeInTheDocument();
  });

  it('explains why a row in use cannot be deleted', async () => {
    const user = userEvent.setup();
    await renderRoute('/settings/departments', {
      api: (req) => {
        if (req.method === 'GET' && req.path === '/departments') return list([TECH]);
        if (req.method === 'DELETE') {
          return apiError(
            409,
            'CONFLICT',
            'This record is still in use by other records. Deactivate it instead of deleting it.',
          );
        }
        return undefined;
      },
    });
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Delete Technical Services' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete department?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/Deactivate it instead/);
  });
});
