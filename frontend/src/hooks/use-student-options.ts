import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { StudentSummary } from '@/types/api';

/** All students as lightweight options for pickers (teacher only). */
export function useStudentOptions(enabled = true) {
  return useQuery({
    queryKey: queryKeys.studentOptions,
    queryFn: () => api.get<StudentSummary[]>('/students/options'),
    enabled,
    staleTime: 60 * 1000,
  });
}
