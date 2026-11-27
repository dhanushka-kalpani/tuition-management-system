import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/services/api-client';

interface Options<TData, TVariables> {
  mutationFn: (variables: TVariables) => Promise<TData>;
  /** Query keys (or key prefixes) to refresh after success. */
  invalidate?: QueryKey[];
  successMessage?: string | ((data: TData) => string);
  onSuccess?: (data: TData, variables: TVariables) => void;
}

/**
 * useMutation with the app's conventions: toast on success/failure and
 * invalidation of related queries. Keeps feature components short.
 */
export function useApiMutation<TData = unknown, TVariables = void>({ mutationFn, invalidate = [], successMessage, onSuccess }: Options<TData, TVariables>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (data, variables) => {
      await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      if (successMessage) toast.success(typeof successMessage === 'function' ? successMessage(data) : successMessage);
      onSuccess?.(data, variables);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.details?.length) return `${error.message}: ${error.details.map((d) => `${d.path} – ${d.message}`).join('; ')}`;
    return error.message;
  }
  return error instanceof Error ? error.message : 'Something went wrong';
}
