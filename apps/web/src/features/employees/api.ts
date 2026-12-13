import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CertificationListQuery,
  CertificationListResponse,
  DashboardReport,
  Employee,
  EmployeeListQuery,
  EmployeeProfile,
  EmployeeSummary,
  EvidenceDownload,
  EvidenceUploadTicket,
  PagedResponse,
  RecordByKind,
  RecordKind,
} from '@mcft/shared';
import { useApi } from '../../auth/authContext';
import { ApiError, type ApiClient } from '../../lib/apiClient';

/*
 * Server state for employees, their records, monitoring and the dashboard. Keys are arrays
 * rooted at the resource, so a change to one employee invalidates exactly what shows them.
 */
export const queryKeys = {
  employees: ['employees'] as const,
  employeeList: (query: Partial<EmployeeListQuery>) => ['employees', 'list', query] as const,
  employee: (id: string) => ['employees', 'detail', id] as const,
  certifications: ['certifications'] as const,
  certificationList: (query: Partial<CertificationListQuery>) =>
    ['certifications', 'list', query] as const,
  /** Every report, the dashboard included: all derive from employee records. */
  reports: ['reports'] as const,
  dashboard: ['reports', 'dashboard'] as const,
  verifications: ['verifications'] as const,
};

/** Builds a query string from defined, non-empty values only. */
export function toSearch(params: Record<string, string | number | boolean | undefined | null>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export function useEmployeeList(query: Partial<EmployeeListQuery>) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.employeeList(query),
    queryFn: async ({ signal }) =>
      (
        await api.request<PagedResponse<EmployeeSummary>>(`/employees${toSearch(query)}`, {
          signal,
        })
      ).body,
    // Keep the current page on screen while the next one loads, so the table does not jump.
    placeholderData: keepPreviousData,
  });
}

export function useEmployeeProfile(id: string, history = false) {
  const api = useApi();
  return useQuery({
    queryKey: [...queryKeys.employee(id), { history }],
    queryFn: async ({ signal }) => {
      const { body, version } = await api.request<{ data: EmployeeProfile }>(
        `/employees/${id}${history ? '?history=true' : ''}`,
        { signal },
      );
      return { ...body.data, version: version ?? body.data.version };
    },
  });
}

/** Everything that shows employee data; refreshed after any change to an employee or record. */
export function useInvalidateEmployeeData() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.employees }),
      queryClient.invalidateQueries({ queryKey: queryKeys.certifications }),
      queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      queryClient.invalidateQueries({ queryKey: queryKeys.verifications }),
    ]);
}

export function useSaveEmployee() {
  const api = useApi();
  const invalidate = useInvalidateEmployeeData();
  return useMutation({
    mutationFn: async (input: {
      id?: string;
      version?: number;
      payload: Record<string, unknown>;
    }) => {
      const { body } = input.id
        ? await api.request<{ data: Employee }>(`/employees/${input.id}`, {
            method: 'PATCH',
            body: input.payload,
            ...(input.version === undefined ? {} : { ifMatch: input.version }),
          })
        : await api.request<{ data: Employee }>('/employees', {
            method: 'POST',
            body: input.payload,
          });
      return body.data;
    },
    onSettled: invalidate,
  });
}

export function useDeactivateEmployee() {
  const api = useApi();
  const invalidate = useInvalidateEmployeeData();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.request<void>(`/employees/${id}`, { method: 'DELETE' });
    },
    onSettled: invalidate,
  });
}

// Records -------------------------------------------------------------------------------------

export interface SaveRecordInput {
  kind: RecordKind;
  employeeId: string;
  /** Present when editing. */
  record?: { id: string; version: number };
  payload: Record<string, unknown>;
}

export function useSaveRecord() {
  const api = useApi();
  const invalidate = useInvalidateEmployeeData();
  return useMutation({
    mutationFn: async ({ kind, employeeId, record, payload }: SaveRecordInput) => {
      const base = `/employees/${employeeId}/${kind}`;
      const { body } = record
        ? await api.request<{ data: RecordByKind[RecordKind] }>(`${base}/${record.id}`, {
            method: 'PATCH',
            body: payload,
            ifMatch: record.version,
          })
        : await api.request<{ data: RecordByKind[RecordKind] }>(base, {
            method: 'POST',
            body: payload,
          });
      return body.data;
    },
    onSettled: invalidate,
  });
}

export function useRemoveRecord() {
  const api = useApi();
  const invalidate = useInvalidateEmployeeData();
  return useMutation({
    mutationFn: async (input: {
      kind: RecordKind;
      employeeId: string;
      recordId: string;
      reason?: string;
    }) => {
      await api.request<void>(`/employees/${input.employeeId}/${input.kind}/${input.recordId}`, {
        method: 'DELETE',
        ...(input.reason ? { body: { reason: input.reason } } : {}),
      });
    },
    onSettled: invalidate,
  });
}

// Evidence ------------------------------------------------------------------------------------

export type EvidenceKind = Extract<RecordKind, 'certifications' | 'training'>;

/**
 * Uploads a file in three steps: ask the API for a one-off upload address, send the file
 * straight to storage, then ask the API to check it and attach it to the record.
 */
export async function uploadEvidence(
  api: ApiClient,
  target: { kind: EvidenceKind; employeeId: string; recordId: string },
  file: File,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): Promise<void> {
  const base = `/employees/${target.employeeId}/${target.kind}/${target.recordId}/evidence`;
  const { body } = await api.request<{ data: EvidenceUploadTicket }>(base, {
    method: 'POST',
    body: { content_type: file.type, size: file.size },
  });
  let response: Response;
  try {
    response = await fetchImpl(body.data.upload_url, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': file.type, 'x-upsert': 'false' },
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 'The file could not be uploaded. Try again.', 0);
  }
  if (!response.ok) {
    throw new ApiError(
      'VALIDATION_FAILED',
      'Storage refused the file. Upload a PDF, JPEG or PNG of 5 MB or less.',
      response.status,
    );
  }
  await api.request(`${base}/confirm`, { method: 'POST', body: { path: body.data.path } });
}

export function useUploadEvidence() {
  const api = useApi();
  const invalidate = useInvalidateEmployeeData();
  return useMutation({
    mutationFn: (input: { kind: EvidenceKind; employeeId: string; recordId: string; file: File }) =>
      uploadEvidence(api, input, input.file),
    onSettled: invalidate,
  });
}

/** Fetches a short-lived download link and opens it in a new tab. */
export function useOpenEvidence() {
  const api = useApi();
  return useMutation({
    mutationFn: async (input: { kind: EvidenceKind; employeeId: string; recordId: string }) => {
      const { body } = await api.request<{ data: EvidenceDownload }>(
        `/employees/${input.employeeId}/${input.kind}/${input.recordId}/evidence`,
      );
      return body.data.url;
    },
  });
}

// Monitoring and dashboard --------------------------------------------------------------------

export function useCertificationList(query: Partial<CertificationListQuery>) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.certificationList(query),
    queryFn: async ({ signal }) =>
      (
        await api.request<CertificationListResponse>(`/certifications${toSearch(query)}`, {
          signal,
        })
      ).body,
    placeholderData: keepPreviousData,
  });
}

export function useDashboard() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: async ({ signal }) =>
      (await api.request<{ data: DashboardReport }>('/reports/dashboard', { signal })).body.data,
  });
}
