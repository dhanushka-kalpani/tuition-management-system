import { useInfiniteQuery, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Message } from '@/types/api';

export interface ThreadPage {
  messages: Message[];
  hasMore: boolean;
}

type ThreadData = InfiniteData<ThreadPage, string | undefined>;

/**
 * Message history for one conversation, newest page first.
 * `fetchNextPage` loads *older* messages (cursor = oldest loaded createdAt).
 */
export function useThread(studentId: string | undefined) {
  const query = useInfiniteQuery({
    queryKey: queryKeys.messages(studentId ?? ''),
    queryFn: ({ pageParam }) => api.get<ThreadPage>(`/messages/conversations/${studentId}/messages`, { before: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.messages[0]?.createdAt : undefined),
    enabled: Boolean(studentId),
  });

  // Pages are newest-first; flatten oldest → newest, de-duplicated by id.
  const messages = useMemo(() => {
    const seen = new Map<string, Message>();
    for (const page of [...(query.data?.pages ?? [])].reverse()) {
      for (const message of page.messages) seen.set(message.id, message);
    }
    return [...seen.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [query.data]);

  return { ...query, messages };
}

/** Appends a message (from a send or a socket event) to a cached thread without refetching. */
export function addMessageToThread(queryClient: QueryClient, studentId: string, message: Message): void {
  queryClient.setQueryData<ThreadData>(queryKeys.messages(studentId), (old) => {
    if (!old || old.pages.length === 0) return old;
    if (old.pages.some((page) => page.messages.some((m) => m.id === message.id))) return old;
    const [newest, ...older] = old.pages;
    return { ...old, pages: [{ ...newest, messages: [...newest.messages, message] }, ...older] };
  });
}

/** Locally marks messages received by `userId` as read (after POST …/read succeeds). */
export function markThreadReadLocally(queryClient: QueryClient, studentId: string, userId: string, readAt: string): void {
  queryClient.setQueryData<ThreadData>(queryKeys.messages(studentId), (old) =>
    old
      ? {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            messages: page.messages.map((m) => (m.recipientId === userId && !m.readAt ? { ...m, readAt } : m)),
          })),
        }
      : old,
  );
}
