import { lazy } from 'react';

/*
 * Every page but the dashboard loads on first visit, so signing in downloads only the shell
 * and the dashboard. Named exports are adapted to React.lazy's default-export shape.
 */
export const CertificationsPage = lazy(() =>
  import('./features/certifications/CertificationsPage').then((module) => ({
    default: module.CertificationsPage,
  })),
);
export const EmployeeProfilePage = lazy(() =>
  import('./features/employees/EmployeeProfilePage').then((module) => ({
    default: module.EmployeeProfilePage,
  })),
);
export const EmployeesPage = lazy(() =>
  import('./features/employees/EmployeesPage').then((module) => ({
    default: module.EmployeesPage,
  })),
);
export const MyProfilePage = lazy(() =>
  import('./features/employees/MyProfilePage').then((module) => ({
    default: module.MyProfilePage,
  })),
);
export const ProfileCompletenessPage = lazy(() =>
  import('./features/reports/ProfileCompletenessPage').then((module) => ({
    default: module.ProfileCompletenessPage,
  })),
);
export const SkillsMatrixPage = lazy(() =>
  import('./features/reports/SkillsMatrixPage').then((module) => ({
    default: module.SkillsMatrixPage,
  })),
);
export const ProgramCompliancePage = lazy(() =>
  import('./features/training/ProgramCompliancePage').then((module) => ({
    default: module.ProgramCompliancePage,
  })),
);
export const TrainingPage = lazy(() =>
  import('./features/training/TrainingPage').then((module) => ({ default: module.TrainingPage })),
);
export const VerificationsPage = lazy(() =>
  import('./features/verifications/VerificationsPage').then((module) => ({
    default: module.VerificationsPage,
  })),
);
export const ReferenceResourcePage = lazy(() =>
  import('./features/settings/ReferenceResourcePage').then((module) => ({
    default: module.ReferenceResourcePage,
  })),
);
export const SettingsIndexPage = lazy(() =>
  import('./features/settings/SettingsIndexPage').then((module) => ({
    default: module.SettingsIndexPage,
  })),
);
