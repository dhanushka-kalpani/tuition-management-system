import { FileText, Link2, NotebookPen, Presentation, Youtube, type LucideIcon } from 'lucide-react';
import type { ResourceType } from '@/types/api';

/** Display metadata (label, icon, colour) for each resource type. */
export const RESOURCE_TYPES: Record<ResourceType, { label: string; icon: LucideIcon; tone: string; needsFile: boolean }> = {
  pdf: { label: 'PDF document', icon: FileText, tone: 'bg-destructive/10 text-destructive', needsFile: true },
  youtube: { label: 'YouTube video', icon: Youtube, tone: 'bg-red-500/10 text-red-600 dark:text-red-400', needsFile: false },
  link: { label: 'External link', icon: Link2, tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400', needsFile: false },
  note: { label: 'Study notes', icon: NotebookPen, tone: 'bg-accent/10 text-accent', needsFile: true },
  presentation: { label: 'Presentation', icon: Presentation, tone: 'bg-warning/15 text-warning', needsFile: true },
};

export const RESOURCE_TYPE_OPTIONS = Object.entries(RESOURCE_TYPES).map(([value, meta]) => ({ value: value as ResourceType, label: meta.label }));

export const youtubeThumbnail = (videoId: string) => `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
export const youtubeEmbed = (videoId: string) => `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
