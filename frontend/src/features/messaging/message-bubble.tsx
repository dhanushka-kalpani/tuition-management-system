import { Check, CheckCheck } from 'lucide-react';
import { FileChip } from '@/components/file-chip';
import type { Message } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatTime } from '@/utils/format';

/** One chat message. Own messages are right-aligned with a read receipt (✓ sent, ✓✓ read). */
export function MessageBubble({ message, mine }: { message: Message; mine: boolean }) {
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[85%] space-y-1.5 rounded-2xl px-3.5 py-2 text-sm shadow-sm sm:max-w-[70%]',
          mine ? 'rounded-br-md bg-primary text-primary-foreground' : 'rounded-bl-md border bg-card',
        )}
      >
        {message.body && <p className="whitespace-pre-wrap break-words">{message.body}</p>}
        {message.attachment && (
          <div className={cn(mine && '[&>button]:border-primary-foreground/30 [&>button]:bg-primary-foreground/10 [&>button]:text-primary-foreground')}>
            <FileChip file={message.attachment} downloadPath={`/messages/attachments/${message.id}`} />
          </div>
        )}
        <div className={cn('flex items-center justify-end gap-1 text-[10px]', mine ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
          <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
          {mine &&
            (message.readAt ? (
              <CheckCheck className="h-3.5 w-3.5" aria-label="Read" />
            ) : (
              <Check className="h-3.5 w-3.5" aria-label="Sent" />
            ))}
        </div>
      </div>
    </div>
  );
}
