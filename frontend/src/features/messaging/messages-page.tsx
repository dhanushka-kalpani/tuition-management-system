import { useQuery } from '@tanstack/react-query';
import { MessagesSquare } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/page-header';
import { EmptyState, ErrorState } from '@/components/states';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/auth-context';
import { useSocket } from '@/contexts/socket-context';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Conversation } from '@/types/api';
import { cn } from '@/utils/cn';
import { ChatPane } from './chat-pane';
import { ConversationList } from './conversation-list';

const PANE_HEIGHT = 'h-[calc(100dvh-13rem)] min-h-[420px]';

/**
 * Real-time messaging. Teachers get a conversation list + chat (stacked on
 * mobile, side by side on larger screens); students chat directly with the teacher.
 */
export default function MessagesPage() {
  const { user } = useAuth();
  const { onlineUsers } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: conversations = [], isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.conversations,
    queryFn: () => api.get<Conversation[]>('/messages/conversations'),
  });

  // Presence events update `onlineUsers` live; the server's flag covers users who were online before we connected.
  const isOnline = (conversation: Conversation) => onlineUsers.has(conversation.participant.id) || conversation.online;

  if (!user) return null;

  if (user.role === 'student') {
    const conversation = conversations[0];
    return (
      <>
        <PageHeader title="Messages" description="Chat with your teacher." />
        <Card className={cn('overflow-hidden', PANE_HEIGHT)}>
          {error ? (
            <ErrorState error={error} onRetry={refetch} className="m-4" />
          ) : (
            <ChatPane
              studentId={user.userId}
              participant={conversation?.participant ?? { id: 'teacher', name: 'Teacher', role: 'teacher' }}
              online={conversation ? isOnline(conversation) : false}
            />
          )}
        </Card>
      </>
    );
  }

  const selectedId = searchParams.get('student');
  const selected = conversations.find((c) => c.studentId === selectedId);
  const select = (studentId: string | null) => setSearchParams(studentId ? { student: studentId } : {}, { replace: !studentId });

  return (
    <>
      <PageHeader title="Messages" description="One-to-one conversations with your students." />
      <Card className={cn('grid overflow-hidden md:grid-cols-[320px_minmax(0,1fr)]', PANE_HEIGHT)}>
        <div className={cn('min-h-0 border-r', selectedId ? 'hidden md:block' : 'block')}>
          {error ? (
            <ErrorState error={error} onRetry={refetch} className="m-3" />
          ) : (
            <ConversationList
              conversations={conversations}
              isLoading={isLoading}
              selectedId={selectedId}
              onSelect={select}
              isOnline={isOnline}
              currentUserId={user.userId}
            />
          )}
        </div>
        <div className={cn('min-h-0', selectedId ? 'block' : 'hidden md:block')}>
          {selected ? (
            <ChatPane key={selected.studentId} studentId={selected.studentId} participant={selected.participant} online={isOnline(selected)} onBack={() => select(null)} />
          ) : selectedId && isLoading ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-10 w-48" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : (
            <EmptyState
              icon={MessagesSquare}
              title={selectedId ? 'Conversation not found' : 'Select a conversation'}
              description="Choose a student from the list to view your messages."
              className="m-6 h-[calc(100%-3rem)] border-0"
            />
          )}
        </div>
      </Card>
    </>
  );
}
