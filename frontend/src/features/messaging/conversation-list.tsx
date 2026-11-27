import { isToday } from 'date-fns';
import { MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { SearchInput } from '@/components/search-input';
import { EmptyState } from '@/components/states';
import { StudentAvatar } from '@/components/student-avatar';
import { Skeleton } from '@/components/ui/skeleton';
import type { Conversation } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatDate, formatTime } from '@/utils/format';

interface ConversationListProps {
  conversations: Conversation[];
  isLoading: boolean;
  selectedId: string | null;
  onSelect: (studentId: string) => void;
  isOnline: (conversation: Conversation) => boolean;
  currentUserId: string;
}

const shortTime = (iso: string) => (isToday(new Date(iso)) ? formatTime(iso) : formatDate(iso));

/** Teacher's list of student conversations with search, unread badges and online dots. */
export function ConversationList({ conversations, isLoading, selectedId, onSelect, isOnline, currentUserId }: ConversationListProps) {
  const [search, setSearch] = useState('');
  const filtered = conversations.filter((c) =>
    `${c.participant.name} ${c.participant.studentCode ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b p-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search students…" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {isLoading &&
          Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-48" />
              </div>
            </div>
          ))}
        {!isLoading && filtered.length === 0 && (
          <EmptyState icon={MessageSquare} title={search ? 'No matching students' : 'No conversations'} className="m-3 border-0" />
        )}
        {filtered.map((conversation) => {
          const { lastMessage } = conversation;
          const selected = conversation.studentId === selectedId;
          return (
            <button
              key={conversation.studentId}
              type="button"
              onClick={() => onSelect(conversation.studentId)}
              className={cn(
                'flex w-full items-center gap-3 border-b px-4 py-3 text-left transition-colors last:border-0 hover:bg-muted/60',
                selected && 'bg-primary/5 hover:bg-primary/10',
              )}
            >
              <span className="relative">
                <StudentAvatar studentId={conversation.studentId} name={conversation.participant.name} hasAvatar={conversation.participant.hasAvatar} className="h-10 w-10" />
                {isOnline(conversation) && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-card bg-success" aria-label="Online" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cn('truncate text-sm', conversation.unreadCount > 0 ? 'font-semibold' : 'font-medium')}>{conversation.participant.name}</span>
                  {lastMessage && <span className="shrink-0 text-[11px] text-muted-foreground">{shortTime(lastMessage.createdAt)}</span>}
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className={cn('truncate text-xs', conversation.unreadCount > 0 ? 'text-foreground' : 'text-muted-foreground')}>
                    {lastMessage
                      ? `${lastMessage.senderId === currentUserId ? 'You: ' : ''}${lastMessage.body || `📎 ${lastMessage.attachment?.name ?? 'Attachment'}`}`
                      : (conversation.participant.studentCode ?? 'No messages yet')}
                  </span>
                  {conversation.unreadCount > 0 && (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                      {conversation.unreadCount}
                    </span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
