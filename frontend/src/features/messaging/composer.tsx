import { FileText, Loader2, Paperclip, SendHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import { DOCUMENT_ACCEPT } from '@/components/file-dropzone';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { formatFileSize } from '@/utils/format';

const MAX_FILE_MB = 15;
const TYPING_IDLE_MS = 2000;

interface ComposerProps {
  onSend: (body: string, file: File | null) => Promise<unknown>;
  onTypingChange: (isTyping: boolean) => void;
  disabled?: boolean;
}

/** Message input: Enter sends, Shift+Enter adds a new line, one optional attachment. */
export function Composer({ onSend, onTypingChange, disabled }: ComposerProps) {
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const typing = useRef(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>();

  const stopTyping = () => {
    clearTimeout(idleTimer.current);
    if (typing.current) {
      typing.current = false;
      onTypingChange(false);
    }
  };

  // Tell the other side we stopped typing if the chat closes mid-sentence.
  useEffect(() => () => stopTyping(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleChange = (value: string) => {
    setBody(value);
    if (!typing.current && value.trim()) {
      typing.current = true;
      onTypingChange(true);
    }
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  };

  const send = async () => {
    if (sending || (!body.trim() && !file)) return;
    setSending(true);
    stopTyping();
    try {
      await onSend(body.trim(), file);
      setBody('');
      setFile(null);
    } catch {
      // error toast is shown by the caller; keep the draft so nothing is lost
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  };

  const pickFile = (selected: File | undefined) => {
    if (!selected) return;
    const extension = `.${selected.name.split('.').pop()?.toLowerCase()}`;
    if (!DOCUMENT_ACCEPT.split(',').includes(extension)) return toast.error('This file type is not allowed');
    if (selected.size > MAX_FILE_MB * 1024 * 1024) return toast.error(`Files must be smaller than ${MAX_FILE_MB} MB`);
    setFile(selected);
  };

  return (
    <div className="border-t bg-card p-3">
      {file && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          <FileText className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
          <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => setFile(null)} aria-label="Remove attachment">
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
      <div className="flex items-end gap-2">
        <Button type="button" variant="ghost" size="icon" className="shrink-0" onClick={() => fileInput.current?.click()} disabled={disabled || sending} aria-label="Attach a file">
          <Paperclip className="h-5 w-5" />
        </Button>
        <input
          ref={fileInput}
          type="file"
          className="hidden"
          accept={DOCUMENT_ACCEPT}
          onChange={(event) => {
            pickFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <Textarea
          value={body}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Write a message…"
          rows={1}
          maxLength={5000}
          disabled={disabled}
          className="max-h-36 min-h-10 resize-none py-2.5"
          aria-label="Message"
        />
        <Button type="button" size="icon" className="h-10 w-10 shrink-0" onClick={() => void send()} disabled={disabled || sending || (!body.trim() && !file)} aria-label="Send message">
          {sending ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
        </Button>
      </div>
      <p className="mt-1.5 hidden text-[11px] text-muted-foreground sm:block">Enter to send · Shift + Enter for a new line</p>
    </div>
  );
}
