import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../../test/renderRoute';

describe('dashboard without data', () => {
  it('shows the six summary cards with an explicit no-data state, never fake numbers', async () => {
    await renderRoute('/');
    const summary = screen.getByRole('list', { name: 'Workforce summary' });
    const cards = within(summary).getAllByRole('listitem');

    expect(cards).toHaveLength(6);
    for (const card of cards) {
      expect(within(card).getByText('No data yet')).toBeInTheDocument();
    }
    expect(summary).not.toHaveTextContent(/\d+%/);
  });

  it('renders every panel as a labelled region', async () => {
    await renderRoute('/');

    for (const name of [
      'Certification Monitoring',
      'Workforce Skills Overview',
      'Training Overview',
      'Employee Directory',
      'Data Quality',
      'Quick Actions',
    ]) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    }
  });

  it('gives each "View all" link a distinct accessible name', async () => {
    await renderRoute('/');

    expect(screen.getByRole('link', { name: /view all certifications/i })).toHaveAttribute(
      'href',
      '/certifications',
    );
    expect(screen.getByRole('link', { name: /view all skills/i })).toHaveAttribute(
      'href',
      '/skills-matrix',
    );
    expect(screen.getByRole('link', { name: /view all employees/i })).toHaveAttribute(
      'href',
      '/employees',
    );
  });

  it('points to adding the first employee while the directory is empty', async () => {
    await renderRoute('/');
    const directory = screen.getByRole('region', { name: 'Employee Directory' });

    expect(within(directory).getByText('No employees yet')).toBeInTheDocument();
    expect(within(directory).getByRole('link', { name: 'Add the first employee' })).toHaveAttribute(
      'href',
      '/employees',
    );
  });

  it('exposes profile completeness as a progress bar with no value yet', async () => {
    await renderRoute('/');
    const bar = screen.getByRole('progressbar', { name: 'Profile completeness' });

    expect(bar).toHaveAttribute('aria-valuetext', 'No data yet');
    expect(bar).not.toHaveAttribute('aria-valuenow');
  });
});
