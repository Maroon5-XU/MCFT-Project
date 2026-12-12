import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { EmployeeProfile } from '@mcft/shared';
import { apiError } from '../../test/fakeApi';
import { fakeMe } from '../../test/fakeAuth';
import { IDS, referenceHandler, sampleProfile, sampleSkill } from '../../test/fixtures';
import { renderRoute } from '../../test/renderRoute';

type Request = { method: string; path: string; body: unknown };
type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | undefined;

function profileApi(profile: EmployeeProfile, extra?: (request: Request) => Reply) {
  const calls: Request[] = [];
  const handler = (request: Request): Reply => {
    calls.push(request);
    const fromExtra = extra?.(request);
    if (fromExtra) return fromExtra;
    if (request.method === 'GET' && request.path.startsWith(`/employees/${profile.id}`)) {
      return { status: 200, body: { data: profile }, headers: { ETag: `"${profile.version}"` } };
    }
    return referenceHandler(request);
  };
  return { handler, calls };
}

/** The employee's own sign-in, linked to the sample employee record. */
const selfMe = fakeMe('employee', {
  employee: {
    id: IDS.employee,
    employee_no: 'T-1010',
    first_name: 'Emmanuel',
    last_name: 'Tolentino',
    department: { id: IDS.department, name: 'Technical Services' },
    position: { id: IDS.position, title: 'Senior Service Technician' },
  },
});

describe('employee profile', () => {
  it('shows the employee and their records to HR, with a way back to the directory', async () => {
    const { handler } = profileApi(
      sampleProfile({
        permissions: { edit_employee: true, record_write: 'reviewer', archive_records: true },
      }),
    );
    await renderRoute(`/employees/${IDS.employee}`, { role: 'hr', api: handler });

    expect(await screen.findByRole('heading', { name: 'Emmanuel Tolentino' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All employees' })).toHaveAttribute(
      'href',
      '/employees',
    );
    const skills = screen.getByRole('region', { name: 'Skills (1)' });
    expect(
      within(skills).getByRole('rowheader', { name: /Refrigeration repair/ }),
    ).toBeInTheDocument();
    const certifications = screen.getByRole('region', { name: 'Certifications (1)' });
    expect(
      within(certifications).getByRole('rowheader', { name: /TESDA NC II/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit details' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Profile completeness' })).toBeInTheDocument();
  });

  it('says so when the employee is missing or out of scope', async () => {
    await renderRoute(`/employees/${IDS.colleague}`, {
      role: 'manager',
      api: (request) =>
        request.path.startsWith(`/employees/${IDS.colleague}`)
          ? apiError(404, 'NOT_FOUND', 'Employee not found.')
          : undefined,
    });

    expect(await screen.findByText('Employee not found')).toBeInTheDocument();
  });

  it('treats a malformed id as a missing page without calling the API', async () => {
    const { handler, calls } = profileApi(sampleProfile());
    await renderRoute('/employees/not-a-uuid', { role: 'hr', api: handler });

    expect(await screen.findByText("We couldn't find that page")).toBeInTheDocument();
    expect(calls.filter((call) => call.path.startsWith('/employees'))).toHaveLength(0);
  });

  it('lets HR deactivate an employee after confirming', async () => {
    const { handler, calls } = profileApi(
      sampleProfile({
        permissions: { edit_employee: true, record_write: 'reviewer', archive_records: true },
      }),
      (request) =>
        request.method === 'DELETE' && request.path === `/employees/${IDS.employee}`
          ? { status: 204 }
          : undefined,
    );
    await renderRoute(`/employees/${IDS.employee}`, { role: 'hr', api: handler });

    await userEvent.click(await screen.findByRole('button', { name: 'Deactivate' }));
    const dialog = screen.getByRole('dialog', { name: 'Deactivate Emmanuel Tolentino?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

    expect(await screen.findByText('Emmanuel Tolentino deactivated.')).toBeInTheDocument();
    expect(calls.some((call) => call.method === 'DELETE')).toBe(true);
  });
});

describe('my profile', () => {
  it('sends a new skill for review and confirms it', async () => {
    const { handler, calls } = profileApi(sampleProfile(), (request) =>
      request.method === 'POST' && request.path === `/employees/${IDS.employee}/skills`
        ? {
            status: 201,
            body: { data: sampleSkill({ id: 'new-skill', verification_status: 'pending' }) },
          }
        : undefined,
    );
    await renderRoute('/profile', { role: 'employee', me: selfMe, api: handler });

    await userEvent.click(await screen.findByRole('button', { name: 'Add a skill' }));
    const dialog = screen.getByRole('dialog', { name: 'Add a skill' });
    const skillSelect = within(dialog).getByRole('combobox', { name: /skill/i });
    // A skill already on the profile is not offered again.
    await waitFor(() =>
      expect(
        within(skillSelect).getByRole('option', { name: 'Forklift operation' }),
      ).toBeInTheDocument(),
    );
    expect(within(skillSelect).queryByRole('option', { name: 'Refrigeration repair' })).toBeNull();

    await userEvent.selectOptions(skillSelect, 'Forklift operation');
    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', { name: /competency level/i }),
      '1 · Beginner',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send for review' }));

    expect(await screen.findByText('Skill sent for review.')).toBeInTheDocument();
    const post = calls.find((call) => call.method === 'POST');
    expect(post?.body).toMatchObject({
      skill_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      competency_level_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    });
  });

  it('keeps the form open and points at the field when a choice is missing', async () => {
    const { handler, calls } = profileApi(sampleProfile());
    await renderRoute('/profile', { role: 'employee', me: selfMe, api: handler });

    await userEvent.click(await screen.findByRole('button', { name: 'Add a skill' }));
    const dialog = screen.getByRole('dialog', { name: 'Add a skill' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send for review' }));

    expect(within(dialog).getByText('Choose a skill.')).toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: /skill/i })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('opens the add form from a dashboard shortcut', async () => {
    const { handler } = profileApi(sampleProfile());
    const { router } = await renderRoute('/profile?add=certifications', {
      role: 'employee',
      me: selfMe,
      api: handler,
    });

    expect(await screen.findByRole('dialog', { name: 'Add a certification' })).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('explains when the sign-in has no employee record', async () => {
    await renderRoute('/profile', { role: 'hr', me: fakeMe('hr', { employee: null }) });

    expect(
      await screen.findByText('No employee record is linked to your account'),
    ).toBeInTheDocument();
  });
});
