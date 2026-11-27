import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2, MessageSquare } from 'lucide-react';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/states';
import { StudentAvatar } from '@/components/student-avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/auth-context';
import { useSocket } from '@/contexts/socket-context';
import { errorMessage } from '@/hooks/use-api-mutation';
import { api, toFormData } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Message } from '@/types/api';
import { formatRelativeDay } from '@/utils/format';
import { Composer } from './composer';
import { MessageBubble } from './message-bubble';
import { addMessageToThread, markThreadReadLocally, useThread } from './use-thread';

interface ChatPaneProps {
  studentId: string;
  participant: { id: string; name: string; role: 'teacher' | 'student'; hasAvatar?: boolean; studentCode?: string };
  online: boolean;
  onBack?: () => void;
}

const TYPING_TIMEOUT_MS = 4000;

const dayLabel = (iso: string) => formatRelativeDay(iso).split(',')[0];
const dayKey = (iso: string) => new Date(iso).toDateString();

/**
 * One conversation: history with "load earlier", live updates over Socket.IO,
 * typing indicator, read receipts and the composer.
 */
export function ChatPane({ studentId, participant, online, onBack }: ChatPaneProps) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const queryClient = useQueryClient();
  const { messages, isLoading, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useThread(studentId);
  const [peerTyping, setPeerTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastMarked = useRef<string | null>(null);
  const preserveOffset = useRef<number | null>(null);
  const userId = user?.userId ?? '';

  // ── Mark incoming messages as read whenever a new unread one is visible ──
  const markRead = useMutation({
    mutationFn: () => api.post(`/messages/conversations/${studentId}/read`),
    onSuccess: () => {
      markThreadReadLocally(queryClient, studentId, userId, new Date().toISOString());
      queryClient.invalidateQueries({ queryKey: queryKeys.conversations });
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadMessages });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
  const newestUnreadId = [...messages].reverse().find((m) => m.recipientId === userId && !m.readAt)?.id ?? null;
  useEffect(() => {
    if (newestUnreadId && newestUnreadId !== lastMarked.current) {
      lastMarked.current = newestUnreadId;
      markRead.mutate();
    }
  }, [newestUnreadId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Real-time events for this conversation ──
  useEffect(() => {
    if (!socket) return;
    let typingTimer: ReturnType<typeof setTimeout> | undefined;
    const onMessage = (message: Message) => {
      if (message.studentId !== studentId) return;
      addMessageToThread(queryClient, studentId, message);
      if (message.senderId !== userId) setPeerTyping(false);
    };
    const onTyping = (payload: { studentId: string; userId: string; isTyping: boolean }) => {
      if (payload.studentId !== studentId || payload.userId === userId) return;
      clearTimeout(typingTimer);
      setPeerTyping(payload.isTyping);
      if (payload.isTyping) typingTimer = setTimeout(() => setPeerTyping(false), TYPING_TIMEOUT_MS);
    };
    socket.on('message:new', onMessage);
    socket.on('typing', onTyping);
    return () => {
      clearTimeout(typingTimer);
      socket.off('message:new', onMessage);
      socket.off('typing', onTyping);
    };
  }, [socket, studentId, userId, queryClient]);

  const emitTyping = useCallback((isTyping: boolean) => socket?.emit('typing', { studentId, isTyping }), [socket, studentId]);

  // ── Sending ──
  const send = useMutation({
    mutationFn: ({ body, file }: { body: string; file: File | null }) => {
      const path = `/messages/conversations/${studentId}/messages`;
      return file ? api.upload<Message>(path, toFormData({ body }, { file })) : api.post<Message>(path, { body });
    },
    onSuccess: (message) => {
      addMessageToThread(queryClient, studentId, message);
      queryClient.invalidateQueries({ queryKey: queryKeys.conversations });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  // ── Scrolling: stick to the bottom for new messages, keep position when loading older ones ──
  const newestId = messages.at(-1)?.id;
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    if (preserveOffset.current !== null) {
      element.scrollTop = element.scrollHeight - preserveOffset.current;
      preserveOffset.current = null;
    }
  }, [messages.length]);
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [newestId, peerTyping]);

  const loadEarlier = () => {
    const element = scrollRef.current;
    if (element) preserveOffset.current = element.scrollHeight - element.scrollTop;
    void fetchNextPage();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        {onBack && (
          <Button variant="ghost" size="icon" className="-ml-2 md:hidden" onClick={onBack} aria-label="Back to conversations">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        )}
        <span className="relative">
          <StudentAvatar studentId={participant.role === 'student' ? participant.id : undefined} name={participant.name} hasAvatar={participant.hasAvatar} className="h-10 w-10" />
          {online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-card bg-success" />}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{participant.name}</p>
          <p className="text-xs text-muted-foreground">
            {peerTyping ? <span className="text-primary">typing…</span> : online ? 'Online' : participant.studentCode ?? 'Offline'}
          </p>
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/30 px-4 py-4 scrollbar-thin">
        {isLoading && (
          <div className="space-y-3">
            {[40, 60, 35, 55].map((width, i) => (
              <div key={i} className={i % 2 ? 'flex justify-end' : 'flex'}>
                <Skeleton className="h-12 rounded-2xl" style={{ width: `${width}%` }} />
              </div>
            ))}
          </div>
        )}
        {error && <ErrorState error={error} onRetry={refetch} />}
        {!isLoading && !error && hasNextPage && (
          <div className="flex justify-center">
            <Button variant="outline" size="sm" onClick={loadEarlier} disabled={isFetchingNextPage}>
              {isFetchingNextPage && <Loader2 className="animate-spin" />} Load earlier messages
            </Button>
          </div>
        )}
        {!isLoading && !error && messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
            <MessageSquare className="h-8 w-8" />
            <p>No messages yet. Say hello to {participant.name}!</p>
          </div>
        )}
        {messages.map((message, index) => {
          const showDay = index === 0 || dayKey(messages[index - 1]!.createdAt) !== dayKey(message.createdAt);
          return (
            <Fragment key={message.id}>
              {showDay && (
                <div className="flex justify-center py-1">
                  <span className="rounded-full bg-card px-3 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm">{dayLabel(message.createdAt)}</span>
                </div>
              )}
              <MessageBubble message={message} mine={message.senderId === userId} />
            </Fragment>
          );
        })}
        {peerTyping && (
          <div className="flex">
            <span className="flex gap-1 rounded-2xl rounded-bl-md border bg-card px-3.5 py-3" aria-label={`${participant.name} is typing`}>
              {[0, 150, 300].map((delay) => (
                <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${delay}ms` }} />
              ))}
            </span>
          </div>
        )}
      </div>

      <Composer onSend={(body, file) => send.mutateAsync({ body, file })} onTypingChange={emitTyping} disabled={isLoading} />
    </div>
  );
}
