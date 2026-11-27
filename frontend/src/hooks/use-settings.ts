import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { ClassSettings } from '@/types/api';

/** Class settings (name, currency, thresholds) – cached for the session. */
export function useSettings() {
  return useQuery({ queryKey: queryKeys.settings, queryFn: () => api.get<ClassSettings>('/settings'), staleTime: 10 * 60 * 1000 });
}

/** Currency code for formatting money (falls back to LKR while loading). */
export function useCurrency(): string {
  return useSettings().data?.currency ?? 'LKR';
}
