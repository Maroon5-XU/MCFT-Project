import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  QueueItem,
  RecordByKind,
  RecordKind,
  ReviewDecisionInput,
  VerificationQueueQuery,
  VerificationQueueResponse,
} from '@mcft/shared';
import { useApi } from '../../auth/authContext';
import { queryKeys, toSearch, useInvalidateEmployeeData } from '../employees/api';

export const queueKey = (query: Partial<VerificationQueueQuery>) =>
  [...queryKeys.verifications, 'queue', query] as const;

export function useVerificationQueue(query: Partial<VerificationQueueQuery>) {
  const api = useApi();
  return useQuery({
    queryKey: queueKey(query),
    queryFn: async ({ signal }) =>
      (
        await api.request<VerificationQueueResponse>(`/verifications${toSearch(query)}`, {
          signal,
        })
      ).body,
    placeholderData: keepPreviousData,
  });
}

export interface DecisionInput extends ReviewDecisionInput {
  item: QueueItem;
}

/** Drops one submission from every cached queue page, keeping totals and tab counts in step. */
function withoutItem(
  data: VerificationQueueResponse | undefined,
  kind: RecordKind,
  id: string,
): VerificationQueueResponse | undefined {
  if (!data?.data.some((item) => item.record.id === id)) return data;
  return {
    data: data.data.filter((item) => item.record.id !== id),
    meta: {
      ...data.meta,
      total: Math.max(0, data.meta.total - 1),
      counts: { ...data.meta.counts, [kind]: Math.max(0, data.meta.counts[kind] - 1) },
    },
  };
}

/**
 * Records a decision. The submission leaves the queue at once (rollback is harmless if the
 * server refuses), and everything that counts submissions refreshes when it settles.
 */
export function useDecide() {
  const api = useApi();
  const queryClient = useQueryClient();
  const invalidate = useInvalidateEmployeeData();
  return useMutation({
    mutationFn: async ({ item, decision, remarks }: DecisionInput) =>
      (
        await api.request<{ data: RecordByKind[RecordKind] }>(
          `/verifications/${item.kind}/${item.record.id}/decision`,
          {
            method: 'POST',
            body: remarks ? { decision, remarks } : { decision },
            ifMatch: item.record.version,
          },
        )
      ).body.data,
    onMutate: async ({ item }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.verifications });
      const snapshot = queryClient.getQueriesData<VerificationQueueResponse>({
        queryKey: queryKeys.verifications,
      });
      queryClient.setQueriesData<VerificationQueueResponse>(
        { queryKey: queryKeys.verifications },
        (data) => withoutItem(data, item.kind, item.record.id),
      );
      return { snapshot };
    },
    onError: (_error, _input, context) => {
      for (const [key, data] of context?.snapshot ?? []) queryClient.setQueryData(key, data);
    },
    onSettled: invalidate,
  });
}
