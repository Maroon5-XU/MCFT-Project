import type { ReactElement } from 'react';
import type { RouteObject } from 'react-router';
import { RequireAuth } from './auth/RequireAuth';
import { RequireRole } from './auth/RequireRole';
import { AppShell } from './components/layout/AppShell';
import { CertificationsPage } from './features/certifications/CertificationsPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { EmployeeProfilePage } from './features/employees/EmployeeProfilePage';
import { EmployeesPage } from './features/employees/EmployeesPage';
import { MyProfilePage } from './features/employees/MyProfilePage';
import { ProfileCompletenessPage } from './features/reports/ProfileCompletenessPage';
import { SkillsMatrixPage } from './features/reports/SkillsMatrixPage';
import { ProgramCompliancePage } from './features/training/ProgramCompliancePage';
import { TrainingPage } from './features/training/TrainingPage';
import { VerificationsPage } from './features/verifications/VerificationsPage';
import { ReferenceResourcePage } from './features/settings/ReferenceResourcePage';
import { SettingsIndexPage } from './features/settings/SettingsIndexPage';
import type { PageHandle } from './lib/pageHandle';
import { DASHBOARD_NAV, PROFILE_NAV, SECTION_NAV, SETTINGS_NAV, type NavItem } from './navigation';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RouteErrorPage } from './pages/RouteErrorPage';

const dashboardHandle: PageHandle = {
  title: 'Employee Skills & Competency Management',
  subtitle: DASHBOARD_NAV.subtitle,
};

/** Pages that exist so far; the rest of the sidebar shows a placeholder until built. */
const PAGES: Partial<Record<string, ReactElement>> = {
  '/profile': <MyProfilePage />,
  '/employees': <EmployeesPage />,
  '/certifications': <CertificationsPage />,
  '/verifications': <VerificationsPage />,
  '/skills-matrix': <SkillsMatrixPage />,
  '/training': <TrainingPage />,
  '/reports': <ProfileCompletenessPage />,
};

function navRoute(item: NavItem): RouteObject {
  return {
    path: item.path.slice(1),
    element: (
      <RequireRole roles={item.roles}>
        {PAGES[item.path] ?? <ComingSoonPage label={item.label} />}
      </RequireRole>
    ),
    handle: { title: item.label, subtitle: item.subtitle } satisfies PageHandle,
  };
}

const employeesNav = SECTION_NAV.find((item) => item.path === '/employees');
const trainingNav = SECTION_NAV.find((item) => item.path === '/training');

const settingsHandle: PageHandle = { title: SETTINGS_NAV.label, subtitle: SETTINGS_NAV.subtitle };
const notFoundHandle: PageHandle = { title: 'Page not found', subtitle: '' };

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage />, errorElement: <RouteErrorPage /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    errorElement: <RouteErrorPage />,
    children: [
      {
        // Pathless layout route: errors inside a page render within the shell, not over it.
        errorElement: <RouteErrorPage />,
        children: [
          { index: true, element: <DashboardPage />, handle: dashboardHandle },
          ...[PROFILE_NAV, ...SECTION_NAV].map(navRoute),
          {
            path: 'employees/:id',
            element: (
              <RequireRole roles={employeesNav?.roles ?? []}>
                <EmployeeProfilePage />
              </RequireRole>
            ),
            handle: {
              title: 'Employee profile',
              subtitle: 'Skills, certifications and training on record.',
            } satisfies PageHandle,
          },
          {
            path: 'training/:programId',
            element: (
              <RequireRole roles={trainingNav?.roles ?? []}>
                <ProgramCompliancePage />
              </RequireRole>
            ),
            handle: {
              title: 'Training compliance',
              subtitle: 'Who has completed a required program, and who still needs it.',
            } satisfies PageHandle,
          },
          {
            path: 'settings',
            handle: settingsHandle,
            element: (
              <RequireRole roles={SETTINGS_NAV.roles}>
                <SettingsIndexPage />
              </RequireRole>
            ),
          },
          {
            path: 'settings/:resource',
            handle: settingsHandle,
            element: <ReferenceResourcePage />,
          },
          { path: '*', element: <NotFoundPage />, handle: notFoundHandle },
        ],
      },
    ],
  },
];
