import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ListResponse, ReferenceResourceKey } from '@mcft/shared';
import { useApi } from '../../auth/authContext';
import type { ApiClient } from '../../lib/apiClient';
import type { ReferenceRecord } from './formValues';
import { OPTION_LABEL_FIELD, type FieldDef } from './resourceUi';

export function referenceKey(key: ReferenceResourceKey, includeInactive?: boolean) {
  return includeInactive === undefined
    ? (['reference', key] as const)
    : (['reference', key, { includeInactive }] as const);
}

async function fetchList(
  api: ApiClient,
  key: ReferenceResourceKey,
  includeInactive: boolean,
  signal: AbortSignal,
): Promise<ReferenceRecord[]> {
  const query = includeInactive ? '?include_inactive=true' : '';
  const { body } = await api.request<ListResponse<ReferenceRecord>>(`/${key}${query}`, { signal });
  return body.data;
}

export function useReferenceList(key: ReferenceResourceKey, includeInactive: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: referenceKey(key, includeInactive),
    queryFn: ({ signal }) => fetchList(api, key, includeInactive, signal),
  });
}

export type Lookups = Partial<Record<string, Map<string, { label: string; isActive: boolean }>>>;

/** Labels for every select field's options, keyed by field name. Includes inactive rows. */
export function useLookups(fields: readonly FieldDef[]) {
  const api = useApi();
  const selects = fields.flatMap((field) => (field.kind === 'select' ? [field] : []));
  const results = useQueries({
    queries: selects.map((field) => ({
      queryKey: referenceKey(field.source, true),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchList(api, field.source, true, signal),
    })),
  });

  const lookups: Lookups = {};
  selects.forEach((field, index) => {
    const rows = results[index]?.data;
    if (!rows) return;
    const labelField = OPTION_LABEL_FIELD[field.source];
    lookups[field.name] = new Map(
      rows.map((row) => {
        const label = row[labelField];
        return [
          row.id,
          { label: typeof label === 'string' ? label : row.id, isActive: row.is_active !== false },
        ];
      }),
    );
  });
  return {
    lookups,
    isLoading: results.some((result) => result.isPending),
    isError: results.some((result) => result.isError),
  };
}

interface SaveInput {
  /** Present when editing. */
  record?: ReferenceRecord;
  payload: Record<string, unknown>;
}

export function useSaveReference(key: ReferenceResourceKey) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ record, payload }: SaveInput) => {
      const { body } = record
        ? await api.request<{ data: ReferenceRecord }>(`/${key}/${record.id}`, {
            method: 'PATCH',
            body: payload,
            ifMatch: record.version,
          })
        : await api.request<{ data: ReferenceRecord }>(`/${key}`, {
            method: 'POST',
            body: payload,
          });
      return body.data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: referenceKey(key) }),
  });
}

/**
 * Activates or deactivates a row. The list updates immediately and rolls back if the
 * server refuses, so the switch feels instant on slow connections.
 */
export function useToggleActive(key: ReferenceResourceKey, includeInactive: boolean) {
  const api = useApi();
  const queryClient = useQueryClient();
  const listKey = referenceKey(key, includeInactive);

  return useMutation({
    mutationFn: async (record: ReferenceRecord) => {
      const { body } = await api.request<{ data: ReferenceRecord }>(`/${key}/${record.id}`, {
        method: 'PATCH',
        body: { is_active: record.is_active === false },
        ifMatch: record.version,
      });
      return body.data;
    },
    onMutate: async (record) => {
      await queryClient.cancelQueries({ queryKey: listKey });
      const previous = queryClient.getQueryData<ReferenceRecord[]>(listKey);
      const nextActive = record.is_active === false;
      queryClient.setQueryData<ReferenceRecord[]>(listKey, (rows = []) =>
        !nextActive && !includeInactive
          ? rows.filter((row) => row.id !== record.id)
          : rows.map((row) => (row.id === record.id ? { ...row, is_active: nextActive } : row)),
      );
      return { previous };
    },
    onError: (_error, _record, context) => {
      if (context?.previous) queryClient.setQueryData(listKey, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: referenceKey(key) }),
  });
}

export function useDeleteReference(key: ReferenceResourceKey) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (record: ReferenceRecord) => {
      await api.request<void>(`/${key}/${record.id}`, { method: 'DELETE' });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: referenceKey(key) }),
  });
}

/** Loads the latest copy of one row, used to recover from an edit conflict. */
export function useFetchRecord(key: ReferenceResourceKey) {
  const api = useApi();
  return async (id: string) =>
    (await api.request<{ data: ReferenceRecord }>(`/${key}/${id}`)).body.data;
}
