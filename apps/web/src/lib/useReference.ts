import { useQuery } from '@tanstack/react-query';
import type { ListResponse, ReferenceResourceKey, ReferenceRowMap } from '@mcft/shared';
import { useApi } from '../auth/authContext';

/**
 * A reference list (departments, skills, ...) for pickers and labels. Shares its cache key
 * with the settings screens, so an admin's edit there refreshes every picker.
 */
export function useReference<K extends ReferenceResourceKey>(key: K, includeInactive = false) {
  const api = useApi();
  return useQuery({
    queryKey: ['reference', key, { includeInactive }] as const,
    queryFn: async ({ signal }) =>
      (
        await api.request<ListResponse<ReferenceRowMap[K]>>(
          `/${key}${includeInactive ? '?include_inactive=true' : ''}`,
          { signal },
        )
      ).body.data,
    // Reference data changes rarely; a few minutes of reuse saves a request per dialog.
    staleTime: 5 * 60_000,
  });
}
