import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { DashboardReport } from '@mcft/shared';
import { apiError } from '../../test/fakeApi';
import { EMPTY_REPORT, sampleReport } from '../../test/fixtures';
import { renderRoute } from '../../test/renderRoute';

function withReport(report: DashboardReport) {
  return (request: { method: string; path: string }) =>
    request.path === '/reports/dashboard' ? { status: 200, body: { data: report } } : undefined;
}

async function summaryCards() {
  const summary = await screen.findByRole('list', { name: 'Summary' });
  return within(summary).getAllByRole('listitem');
}

describe('dashboard for HR and admins', () => {
  it('shows the six summary figures from the API, each linking to its page', async () => {
    await renderRoute('/', { api: withReport(sampleReport()) });
    const cards = await summaryCards();

    expect(cards).toHaveLength(6);
    expect(screen.getByTestId('total-employees')).toHaveTextContent('135');
    expect(screen.getByTestId('active-certifications')).toHaveTextContent('51');
    expect(screen.getByTestId('training-completion')).toHaveTextContent('75%');
    expect(screen.getByTestId('training-completion')).toHaveTextContent('150 of 200 required done');
    expect(within(screen.getByTestId('expiring-certifications')).getByRole('link')).toHaveAttribute(
      'href',
      '/certifications?status=expiring',
    );
  });

  it('renders every panel as a labelled region', async () => {
    await renderRoute('/', { api: withReport(sampleReport()) });
    await summaryCards();

    for (const name of [
      'Certification Monitoring',
      'Workforce Skills Overview',
      'Training Overview',
      'Upcoming Renewals',
      'Data Quality',
      'Quick Actions',
    ]) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    }
  });

  it('gives each "View all" link a distinct accessible name', async () => {
    await renderRoute('/', { api: withReport(sampleReport()) });
    await summaryCards();

    expect(screen.getByRole('link', { name: /view all certifications/i })).toHaveAttribute(
      'href',
      '/certifications',
    );
    expect(screen.getByRole('link', { name: /view all skills/i })).toHaveAttribute(
      'href',
      '/skills-matrix',
    );
    expect(screen.getByRole('link', { name: /view all renewals/i })).toHaveAttribute(
      'href',
      '/certifications?status=expiring',
    );
  });

  it('describes the certification split in words, not colour alone', async () => {
    await renderRoute('/', { api: withReport(sampleReport()) });
    await summaryCards();
    const panel = screen.getByRole('region', { name: 'Certification Monitoring' });

    expect(within(panel).getByRole('img')).toHaveAccessibleName(
      'Certifications by status: Active 40 (67%), Expiring 6 (10%), Expired 3 (5%), No expiry 11 (18%)',
    );
    const legend = within(panel).getByRole('list', { name: 'Certification status' });
    expect(
      within(legend)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Active 40', 'Expiring 6', 'Expired 3', 'No expiry 11']);
  });

  it('lists upcoming renewals with links to the employee', async () => {
    await renderRoute('/', { api: withReport(sampleReport()) });
    await summaryCards();
    const panel = screen.getByRole('region', { name: 'Upcoming Renewals' });

    expect(within(panel).getByRole('link', { name: 'Emmanuel Tolentino' })).toHaveAttribute(
      'href',
      '/employees/11111111-1111-4111-8111-111111111111',
    );
    expect(panel).toHaveTextContent('in 18 days');
  });

  it('shows clear empty states when nothing is recorded yet, never fake numbers', async () => {
    await renderRoute('/', { api: withReport(EMPTY_REPORT) });
    await summaryCards();

    expect(screen.getByText('No verified certifications yet')).toBeInTheDocument();
    expect(screen.getByText('No verified skills yet')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Training Overview' })).getByText(
        'No required training',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Nothing to renew')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('training-completion')).getByText('No data yet'),
    ).toBeInTheDocument();

    const bar = screen.getByRole('progressbar', { name: 'Profile completeness' });
    expect(bar).toHaveAttribute('aria-valuetext', 'No data yet');
    expect(bar).not.toHaveAttribute('aria-valuenow');
  });

  it('offers HR the add-employee shortcut', async () => {
    await renderRoute('/', { role: 'hr', api: withReport(sampleReport()) });
    const actions = await screen.findByRole('region', { name: 'Quick Actions' });

    expect(within(actions).getByRole('link', { name: 'Add Employee' })).toHaveAttribute(
      'href',
      '/employees?new=1',
    );
  });
});

describe('dashboard for managers', () => {
  it('says the counts cover their departments', async () => {
    await renderRoute('/', {
      role: 'manager',
      api: withReport(sampleReport({ scope: 'departments', employees: { active: 18 } })),
    });
    await summaryCards();

    expect(screen.getByTestId('total-employees')).toHaveTextContent('Active, in your departments');
    expect(screen.queryByRole('link', { name: 'Add Employee' })).not.toBeInTheDocument();
  });
});

describe('dashboard for employees', () => {
  it('shows only their own figures and shortcuts to their profile', async () => {
    await renderRoute('/', {
      role: 'employee',
      api: withReport(sampleReport({ scope: 'self', employees: { active: 1 } })),
    });
    await summaryCards();

    expect(screen.getByTestId('profile-completeness')).toHaveTextContent('68%');
    expect(screen.getByRole('region', { name: 'My Certifications' })).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Workforce Skills Overview' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Data Quality' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add a Skill' })).toHaveAttribute(
      'href',
      '/profile?add=skills',
    );
    // Their own renewals name the certification, not themselves.
    expect(
      within(screen.getByRole('region', { name: 'Upcoming Renewals' })).queryByRole('link'),
    ).not.toBeInTheDocument();
  });
});

describe('dashboard loading and errors', () => {
  it('shows a loading state, then an error with a working retry', async () => {
    let calls = 0;
    await renderRoute('/', {
      api: (request) => {
        if (request.path !== '/reports/dashboard') return undefined;
        calls += 1;
        return calls === 1
          ? apiError(500, 'INTERNAL_ERROR', 'Something went wrong.')
          : { status: 200, body: { data: sampleReport() } };
      },
    });

    expect(await screen.findByText('Could not load the dashboard')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByTestId('total-employees')).toHaveTextContent('135');
  });
});
