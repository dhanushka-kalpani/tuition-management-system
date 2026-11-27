import { Download, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { errorMessage } from '@/hooks/use-api-mutation';
import { downloadFile } from '@/services/api-client';
import type { FileReference } from '@/types/api';
import { formatFileSize } from '@/utils/format';

/** A stored file shown as a clickable chip; downloads through the authenticated API. */
export function FileChip({ file, downloadPath }: { file: FileReference; downloadPath: string }) {
  const download = () => downloadFile(downloadPath, undefined, file.name).catch((error) => toast.error(errorMessage(error)));
  return (
    <button
      type="button"
      onClick={download}
      className="group inline-flex max-w-full items-center gap-2 rounded-lg border bg-card px-3 py-2 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5"
    >
      <FileText className="h-4 w-4 shrink-0 text-primary" />
      <span className="min-w-0 truncate">{file.name}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
      <Download className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
    </button>
  );
}
