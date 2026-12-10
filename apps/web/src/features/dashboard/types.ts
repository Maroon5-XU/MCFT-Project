/**
 * Figures shown on the dashboard. Every field is optional: until the API supplies a value
 * the dashboard shows an explicit "no data yet" state instead of placeholder numbers.
 * Phase 3 replaces this with the shared API contract for GET /reports/dashboard.
 */
export interface DashboardFigures {
  totalEmployees?: number;
  certifications?: { active?: number; expiring?: number; expired?: number };
  pendingVerifications?: number;
  trainingCompletionRate?: number;
  training?: { completed?: number; inProgress?: number; notCompleted?: number };
  skills?: { mostCovered?: string; leastCovered?: string };
  profileCompleteness?: {
    rate?: number;
    missingSkills?: number;
    missingCertifications?: number;
    missingTraining?: number;
  };
}

export const EXPIRY_WARNING_DAYS = 30;
