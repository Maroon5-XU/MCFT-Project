import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { QueueItem, VerificationQueueResponse } from '@mcft/shared';
import { apiError } from '../../test/fakeApi';
import { IDS, referenceHandler, sampleSkill } from '../../test/fixtures';
import { renderRoute } from '../../test/renderRoute';

const EMPLOYEE = {
  id: IDS.employee,
  employee_no: 'T-1011',
  name: 'Rhea Magbanua',
  department: { id: IDS.department, name: 'Technical Services' },
  position: { id: IDS.position, title: 'Service Technician' },
};

const NEW_SKILL: QueueItem = {
  kind: 'skills',
  record: sampleSkill({
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    verification_status: 'pending',
    version: 2,
    notes: 'Completed 12 combi oven services.',
    submitted_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    submitted_by: { id: 'u-rhea', name: 'Rhea Magbanua' },
    reviewed_at: null,
    reviewed_by: null,
  }),
  current: null,
  employee: EMPLOYEE,
};

const SKILL_CHANGE: QueueItem = {
  kind: 'skills',
  record: sampleSkill({
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    verification_status: 'pending',
    competency_level: { id: IDS.level, rank: 4, name: 'Advanced' },
    supersedes_id: IDS.skillRecord,
    reviewed_at: null,
    reviewed_by: null,
  }),
  current: sampleSkill(),
  employee: { ...EMPLOYEE, id: IDS.colleague, name: 'Joven Esguerra', employee_no: 'T-1012' },
};

type Reply = { status: number; body?: unknown } | undefined;
type Request = { method: string; path: string; body: unknown; headers: Headers };

function queueApi(items: QueueItem[], decision?: (request: Request) => Reply) {
  let remaining = [...items];
  const calls: Request[] = [];
  const handler = (request: Request): Reply => {
    calls.push(request);
    if (request.method === 'GET' && request.path.startsWith('/verifications')) {
      const body: VerificationQueueResponse = {
        data: remaining,
        meta: {
          total: remaining.length,
          page: 1,
          page_size: 25,
          counts: { skills: remaining.length, certifications: 0, training: 0 },
        },
      };
      return { status: 200, body };
    }
    if (request.method === 'POST' && request.path.includes('/decision')) {
      const reply = decision?.(request) ?? { status: 200, body: { data: NEW_SKILL.record } };
      if (reply.status === 200) {
        remaining = remaining.filter((item) => !request.path.includes(item.record.id));
      }
      return reply;
    }
    return referenceHandler(request);
  };
  return { handler, calls };
}

async function openReview(name: RegExp) {
  await userEvent.click(await screen.findByRole('button', { name }));
  return screen.getByRole('dialog', { name: 'Review skill' });
}

describe('review queue', () => {
  it('lists submissions with what they are, who sent them and when', async () => {
    const { handler } = queueApi([NEW_SKILL, SKILL_CHANGE]);
    await renderRoute('/verifications', { role: 'hr', api: handler });
    const table = await screen.findByRole('table');
    const [, first, second] = within(table).getAllByRole('row');

    expect(first).toHaveTextContent('Rhea Magbanua');
    expect(first).toHaveTextContent('Refrigeration repair');
    expect(first).toHaveTextContent('New');
    expect(first).toHaveTextContent('2 days ago');
    expect(second).toHaveTextContent('Update');
    expect(
      within(screen.getByRole('group', { name: 'Record type' })).getByRole('button', {
        name: 'Skills 2',
      }),
    ).toBeInTheDocument();
  });

  it('shows what a change replaces before the reviewer decides', async () => {
    const { handler } = queueApi([SKILL_CHANGE]);
    await renderRoute('/verifications', { role: 'manager', api: handler });
    const panel = await openReview(/review refrigeration repair for joven esguerra/i);

    expect(within(panel).getByText('Change to verified record')).toBeInTheDocument();
    expect(panel).toHaveTextContent('4 · Advanced');
    expect(panel).toHaveTextContent('Verified now: 3 · Proficient');
  });

  it('approves a submission, removes it from the queue and confirms', async () => {
    const { handler, calls } = queueApi([NEW_SKILL]);
    await renderRoute('/verifications', { role: 'hr', api: handler });
    const panel = await openReview(/review refrigeration repair for rhea magbanua/i);

    await userEvent.click(within(panel).getByRole('button', { name: 'Approve' }));

    expect(
      await screen.findByText('Approved Rhea Magbanua’s Refrigeration repair.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('You are all caught up')).toBeInTheDocument();
    const post = calls.find((call) => call.method === 'POST');
    expect(post?.body).toEqual({ decision: 'approve' });
    expect(post?.headers.get('If-Match')).toBe('"2"');
  });

  it('requires remarks before sending a submission back', async () => {
    const { handler, calls } = queueApi([NEW_SKILL]);
    await renderRoute('/verifications', { role: 'hr', api: handler });
    const panel = await openReview(/review refrigeration repair for rhea magbanua/i);

    await userEvent.click(within(panel).getByRole('radio', { name: 'Request changes' }));
    await userEvent.click(within(panel).getByRole('button', { name: 'Send back for changes' }));

    const remarks = within(panel).getByRole('textbox', { name: /remarks/i });
    expect(remarks).toHaveAttribute('aria-invalid', 'true');
    expect(remarks).toHaveFocus();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);

    await userEvent.type(remarks, 'Add the job order numbers.');
    await userEvent.click(within(panel).getByRole('button', { name: 'Send back for changes' }));
    await waitFor(() =>
      expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
        decision: 'request_changes',
        remarks: 'Add the job order numbers.',
      }),
    );
  });

  it('puts the submission back and explains when someone else decided first', async () => {
    const { handler } = queueApi([NEW_SKILL], () =>
      apiError(
        409,
        'CONFLICT',
        'This skill was already decided by someone else. Reload the queue.',
      ),
    );
    await renderRoute('/verifications', { role: 'hr', api: handler });
    const panel = await openReview(/review refrigeration repair for rhea magbanua/i);

    await userEvent.click(within(panel).getByRole('button', { name: 'Approve' }));

    expect(await within(panel).findByRole('alert')).toHaveTextContent('already decided');
    expect(
      within(panel).getByRole('button', { name: 'Close and refresh the queue' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('Rhea Magbanua');
  });

  it('tells the reviewer when nothing is waiting', async () => {
    const { handler } = queueApi([]);
    await renderRoute('/verifications', { role: 'hr', api: handler });

    expect(await screen.findByText('You are all caught up')).toBeInTheDocument();
  });

  it('is not open to employees', async () => {
    await renderRoute('/verifications', { role: 'employee' });
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
  });
});
