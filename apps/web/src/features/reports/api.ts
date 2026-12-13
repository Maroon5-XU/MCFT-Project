import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type {
  ProfileCompletenessQuery,
  ProfileCompletenessResponse,
  ProgramComplianceQuery,
  ProgramComplianceResponse,
  SkillsMatrixQuery,
  SkillsMatrixResponse,
  TrainingComplianceQuery,
  TrainingComplianceReport,
} from '@mcft/shared';
import { useApi } from '../../auth/authContext';
import { queryKeys, toSearch } from '../employees/api';

/*
 * Workforce reports. Keys sit under ['reports'], which every employee or record change
 * invalidates, so a verified skill shows up in the matrix without a reload.
 */
export const reportKeys = {
  skillsMatrix: (query: Partial<SkillsMatrixQuery>) =>
    [...queryKeys.reports, 'skills-matrix', query] as const,
  trainingCompliance: (query: Partial<TrainingComplianceQuery>) =>
    [...queryKeys.reports, 'training-compliance', query] as const,
  programCompliance: (programId: string, query: Partial<ProgramComplianceQuery>) =>
    [...queryKeys.reports, 'program-compliance', programId, query] as const,
  profileCompleteness: (query: Partial<ProfileCompletenessQuery>) =>
    [...queryKeys.reports, 'profile-completeness', query] as const,
};

export function useSkillsMatrix(query: Partial<SkillsMatrixQuery>) {
  const api = useApi();
  return useQuery({
    queryKey: reportKeys.skillsMatrix(query),
    queryFn: async ({ signal }) =>
      (
        await api.request<SkillsMatrixResponse>(`/reports/skills-matrix${toSearch(query)}`, {
          signal,
        })
      ).body,
    placeholderData: keepPreviousData,
  });
}

export function useTrainingCompliance(query: Partial<TrainingComplianceQuery>) {
  const api = useApi();
  return useQuery({
    queryKey: reportKeys.trainingCompliance(query),
    queryFn: async ({ signal }) =>
      (
        await api.request<TrainingComplianceReport>(
          `/reports/training-compliance${toSearch(query)}`,
          { signal },
        )
      ).body.data,
    placeholderData: keepPreviousData,
  });
}

export function useProgramCompliance(programId: string, query: Partial<ProgramComplianceQuery>) {
  const api = useApi();
  return useQuery({
    queryKey: reportKeys.programCompliance(programId, query),
    queryFn: async ({ signal }) =>
      (
        await api.request<ProgramComplianceResponse>(
          `/training/${programId}/compliance${toSearch(query)}`,
          { signal },
        )
      ).body,
    placeholderData: keepPreviousData,
  });
}

export function useProfileCompleteness(query: Partial<ProfileCompletenessQuery>) {
  const api = useApi();
  return useQuery({
    queryKey: reportKeys.profileCompleteness(query),
    queryFn: async ({ signal }) =>
      (
        await api.request<ProfileCompletenessResponse>(
          `/reports/profile-completeness${toSearch(query)}`,
          { signal },
        )
      ).body,
    placeholderData: keepPreviousData,
  });
}
