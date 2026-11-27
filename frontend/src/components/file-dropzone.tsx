import { FileText, UploadCloud, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';
import { formatFileSize } from '@/utils/format';

/** Mirrors the backend allow-list (backend/src/middleware/upload.ts). */
export const DOCUMENT_ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.odt,.odp,.rtf,.csv,.zip,.png,.jpg,.jpeg';
export const IMAGE_ACCEPT = '.png,.jpg,.jpeg,.webp';

interface FileDropzoneProps {
  files: File[];
  onChange: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxSizeMb?: number;
  hint?: string;
  className?: string;
}

/** Drag-and-drop / click-to-browse file picker with client-side type and size checks. */
export function FileDropzone({ files, onChange, accept = DOCUMENT_ACCEPT, multiple = false, maxFiles = 5, maxSizeMb = 15, hint, className }: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const allowed = accept.split(',').map((ext) => ext.trim().toLowerCase());

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const valid: File[] = [];
    for (const file of Array.from(incoming)) {
      const extension = `.${file.name.split('.').pop()?.toLowerCase()}`;
      if (!allowed.includes(extension)) toast.error(`${file.name}: file type not allowed`);
      else if (file.size > maxSizeMb * 1024 * 1024) toast.error(`${file.name}: larger than ${maxSizeMb} MB`);
      else valid.push(file);
    }
    const next = multiple ? [...files, ...valid].slice(0, maxFiles) : valid.slice(0, 1);
    onChange(next);
  };

  return (
    <div className={cn('space-y-2', className)}>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          addFiles(event.dataTransfer.files);
        }}
        className={cn(
          'flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors hover:border-primary/50 hover:bg-primary/5',
          dragging && 'border-primary bg-primary/5',
        )}
      >
        <UploadCloud className="h-7 w-7 text-muted-foreground" />
        <span className="text-sm font-medium">Drop {multiple ? 'files' : 'a file'} here or click to browse</span>
        <span className="text-xs text-muted-foreground">{hint ?? `PDF, Word, PowerPoint, images · up to ${maxSizeMb} MB`}</span>
      </button>
      <input ref={inputRef} type="file" className="hidden" accept={accept} multiple={multiple} onChange={(event) => {
        addFiles(event.target.files);
        event.target.value = '';
      }} />
      {files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
              <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => onChange(files.filter((_, i) => i !== index))}>
                <X className="h-3.5 w-3.5" />
                <span className="sr-only">Remove</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
