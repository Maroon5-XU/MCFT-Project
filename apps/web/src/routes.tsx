import type { RouteObject } from 'react-router';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './features/dashboard/DashboardPage';
import type { PageHandle } from './lib/pageHandle';
import { DASHBOARD_NAV, SECTION_NAV, SETTINGS_NAV } from './navigation';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RouteErrorPage } from './pages/RouteErrorPage';

const dashboardHandle: PageHandle = {
  title: 'Employee Skills & Competency Management',
  subtitle: DASHBOARD_NAV.subtitle,
};

const notFoundHandle: PageHandle = { title: 'Page not found', subtitle: '' };

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        // Pathless layout route: errors inside a page render within the shell, not over it.
        errorElement: <RouteErrorPage />,
        children: [
          { index: true, element: <DashboardPage />, handle: dashboardHandle },
          ...[...SECTION_NAV, SETTINGS_NAV].map((item): RouteObject => ({
            path: item.path.slice(1),
            element: <ComingSoonPage label={item.label} />,
            handle: { title: item.label, subtitle: item.subtitle } satisfies PageHandle,
          })),
          { path: '*', element: <NotFoundPage />, handle: notFoundHandle },
        ],
      },
    ],
  },
];
