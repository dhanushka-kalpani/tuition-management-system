import { Download, ExternalLink, Eye, Pencil, PlayCircle, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { errorMessage } from '@/hooks/use-api-mutation';
import { apiUrl, downloadFile } from '@/services/api-client';
import type { Resource } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatDate, formatFileSize } from '@/utils/format';
import { RESOURCE_TYPES, youtubeThumbnail } from './resource-meta';

interface ResourceCardProps {
  resource: Resource;
  canManage: boolean;
  onPlay: (resource: Resource) => void;
  onEdit: (resource: Resource) => void;
  onDelete: (resource: Resource) => Promise<unknown>;
}

/** One resource tile. The primary action depends on the type (play, view/download, open link). */
export function ResourceCard({ resource, canManage, onPlay, onEdit, onDelete }: ResourceCardProps) {
  const meta = RESOURCE_TYPES[resource.type];
  const Icon = meta.icon;
  const download = () => downloadFile(`/resources/${resource.id}/download`, undefined, resource.file?.name).catch((error) => toast.error(errorMessage(error)));

  return (
    <Card className="group flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      {resource.type === 'youtube' && resource.youtubeVideoId ? (
        <button type="button" onClick={() => onPlay(resource)} className="relative aspect-video w-full overflow-hidden bg-muted" aria-label={`Play ${resource.title}`}>
          <img src={youtubeThumbnail(resource.youtubeVideoId)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
          <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/35">
            <PlayCircle className="h-12 w-12 text-white drop-shadow-lg" />
          </span>
        </button>
      ) : (
        <div className={cn('flex h-24 items-center justify-center', meta.tone)}>
          <Icon className="h-10 w-10" />
        </div>
      )}

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="line-clamp-2 font-medium leading-snug">{resource.title}</p>
            <p className="text-xs text-muted-foreground">
              {meta.label} · {formatDate(resource.createdAt)}
              {resource.file && ` · ${formatFileSize(resource.file.size)}`}
            </p>
          </div>
          {canManage && (
            <div className="-mr-2 -mt-1 flex shrink-0">
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Edit resource" onClick={() => onEdit(resource)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <ConfirmDialog
                trigger={
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label="Delete resource">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                }
                title="Delete resource?"
                description={`"${resource.title}" will be removed for all students.`}
                confirmLabel="Delete"
                destructive
                onConfirm={() => onDelete(resource)}
              />
            </div>
          )}
        </div>

        {resource.description && <p className="line-clamp-2 text-sm text-muted-foreground">{resource.description}</p>}

        <div className="flex flex-wrap gap-1.5">
          {resource.topic && <Badge variant="default">{resource.topic}</Badge>}
          {resource.lesson && <Badge variant="secondary">{resource.lesson}</Badge>}
          {canManage && resource.audience === 'selected' && (
            <Badge variant="outline">
              <Users className="h-3 w-3" /> {resource.studentIds.length} selected
            </Badge>
          )}
        </div>

        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {resource.type === 'youtube' && (
            <Button size="sm" onClick={() => onPlay(resource)}>
              <PlayCircle /> Watch
            </Button>
          )}
          {resource.file && (
            <>
              {resource.file.mimeType === 'application/pdf' && (
                <Button size="sm" variant="outline" asChild>
                  <a href={apiUrl(`/resources/${resource.id}/download`, { inline: 1 })} target="_blank" rel="noopener noreferrer">
                    <Eye /> View
                  </a>
                </Button>
              )}
              <Button size="sm" variant={resource.file.mimeType === 'application/pdf' ? 'ghost' : 'outline'} onClick={download}>
                <Download /> Download
              </Button>
            </>
          )}
          {resource.url && resource.type !== 'youtube' && (
            <Button size="sm" variant="outline" asChild>
              <a href={resource.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Open link
              </a>
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
