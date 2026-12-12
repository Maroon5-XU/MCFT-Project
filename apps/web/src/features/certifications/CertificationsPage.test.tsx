import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { CertificationListResponse, MonitoredCertification } from '@mcft/shared';
import { formatDate } from '../../lib/format';
import { IDS, referenceHandler } from '../../test/fixtures';
import { renderRoute } from '../../test/renderRoute';

const CERT: MonitoredCertification = {
  id: IDS.certRecord,
  employee: {
    id: IDS.employee,
    employee_no: 'T-1010',
    name: 'Emmanuel Tolentino',
    department: { id: IDS.department, name: 'Technical Services' },
  },
  certification_type: { id: IDS.certType, name: 'TESDA NC II' },
  credential_no: 'NC2-0001',
  issuing_body: 'TESDA',
  issued_on: '2024-01-15',
  expires_on: '2026-12-30',
  validity_status: 'expiring',
  days_until_expiry: 18,
  has_evidence: true,
};

function certificationsApi(data: MonitoredCertification[] = [CERT]) {
  const requests: string[] = [];
  const handler = (request: { method: string; path: string }) => {
    if (request.method === 'GET' && request.path.startsWith('/certifications?')) {
      requests.push(request.path);
      const body: CertificationListResponse = {
        data,
        meta: {
          total: data.length,
          page: 1,
          page_size: 25,
          counts: { active: 40, expiring: 6, expired: 3, no_expiry: 11 },
        },
      };
      return { status: 200, body };
    }
    return referenceHandler(request);
  };
  return { handler, requests };
}

describe('certification monitoring', () => {
  it('lists certifications with expiry, status and evidence', async () => {
    const { handler } = certificationsApi();
    await renderRoute('/certifications', { role: 'hr', api: handler });
    const table = await screen.findByRole('table');
    const row = within(table).getAllByRole('row')[1];
    if (!row) throw new Error('expected a data row');

    expect(within(row).getByRole('link', { name: 'Emmanuel Tolentino' })).toHaveAttribute(
      'href',
      `/employees/${IDS.employee}`,
    );
    expect(row).toHaveTextContent(formatDate('2026-12-30'));
    expect(row).toHaveTextContent('in 18 days');
    expect(row).toHaveTextContent('Expiring');
    expect(row).toHaveTextContent('Attached');
  });

  it('shows a count on each status tab and filters by the chosen one', async () => {
    const { handler, requests } = certificationsApi();
    const { router } = await renderRoute('/certifications', { role: 'hr', api: handler });
    await screen.findByRole('table');
    const tabs = screen.getByRole('group', { name: 'Validity status' });

    expect(within(tabs).getByRole('button', { name: 'All 60' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(within(tabs).getByRole('button', { name: 'Expired 3' }));

    await waitFor(() => expect(requests.at(-1)).toContain('status=expired'));
    expect(router.state.location.search).toBe('?status=expired');
    expect(within(tabs).getByRole('button', { name: 'Expired 3' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('opens on the status in the URL, as the dashboard links do', async () => {
    const { handler, requests } = certificationsApi();
    await renderRoute('/certifications?status=expiring', { role: 'manager', api: handler });
    await screen.findByRole('table');

    expect(requests[0]).toContain('status=expiring');
  });

  it('explains an empty result under a status filter', async () => {
    const { handler } = certificationsApi([]);
    await renderRoute('/certifications?status=expired', { role: 'hr', api: handler });

    expect(await screen.findByText('No expired certifications match')).toBeInTheDocument();
  });

  it('is not open to employees', async () => {
    await renderRoute('/certifications', { role: 'employee' });
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
  });
});
