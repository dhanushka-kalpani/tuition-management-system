import { useQuery } from '@tanstack/react-query';
import { BookOpen, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/page-header';
import { SearchInput } from '@/components/search-input';
import { EmptyState, ErrorState } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/auth-context';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Resource, ResourceType } from '@/types/api';
import { ResourceCard } from './resource-card';
import { ResourceFormDialog } from './resource-form-dialog';
import { RESOURCE_TYPE_OPTIONS, youtubeEmbed } from './resource-meta';

const ALL = 'all';

/** Learning resources – browse for everyone, manage for the teacher. */
export default function ResourcesPage() {
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher';
  const [search, setSearch] = useState('');
  const [type, setType] = useState<ResourceType | typeof ALL>(ALL);
  const [topic, setTopic] = useState<string>(ALL);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Resource | null>(null);
  const [playing, setPlaying] = useState<Resource | null>(null);
  const debouncedSearch = useDebounce(search);

  const params = { search: debouncedSearch || undefined, type: type === ALL ? undefined : type, topic: topic === ALL ? undefined : topic };
  const { data: resources, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.resources(params),
    queryFn: () => api.get<Resource[]>('/resources', params),
  });
  const { data: topics = [] } = useQuery({ queryKey: queryKeys.resourceTopics, queryFn: () => api.get<string[]>('/resources/topics') });

  const remove = useApiMutation({
    mutationFn: (resource: Resource) => api.delete(`/resources/${resource.id}`),
    invalidate: [['resources'], ['dashboard']],
    successMessage: 'Resource deleted',
  });

  // Group by topic so related material sits together; untagged items go last.
  const groups = useMemo(() => {
    const map = new Map<string, Resource[]>();
    for (const resource of resources ?? []) {
      const key = resource.topic ?? 'Other';
      map.set(key, [...(map.get(key) ?? []), resource]);
    }
    return [...map.entries()].sort(([a], [b]) => (a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b)));
  }, [resources]);

  const filtersActive = Boolean(debouncedSearch) || type !== ALL || topic !== ALL;

  return (
    <div>
      <PageHeader
        title="Learning resources"
        description={isTeacher ? 'Share PDFs, notes, presentations, videos and links with your students.' : 'Study materials shared by your teacher.'}
        actions={
          isTeacher && (
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus /> Add resource
            </Button>
          )
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <SearchInput value={search} onChange={setSearch} placeholder="Search resources…" className="flex-1" />
        <Select value={type} onValueChange={(value) => setType(value as ResourceType | typeof ALL)}>
          <SelectTrigger className="sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {RESOURCE_TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={topic} onValueChange={setTopic}>
          <SelectTrigger className="sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All topics</SelectItem>
            {topics.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-72 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : !resources?.length ? (
        <EmptyState
          icon={BookOpen}
          title={filtersActive ? 'No matching resources' : 'No resources yet'}
          description={filtersActive ? 'Try a different search or filter.' : isTeacher ? 'Add your first PDF, video or link.' : 'Your teacher has not shared any materials yet.'}
          action={
            isTeacher && !filtersActive ? (
              <Button onClick={() => setFormOpen(true)}>
                <Plus /> Add resource
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-8">
          {groups.map(([groupTopic, items]) => (
            <section key={groupTopic} className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {groupTopic}
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium normal-case tracking-normal">{items.length}</span>
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((resource) => (
                  <ResourceCard
                    key={resource.id}
                    resource={resource}
                    canManage={isTeacher}
                    onPlay={setPlaying}
                    onEdit={(r) => {
                      setEditing(r);
                      setFormOpen(true);
                    }}
                    onDelete={(r) => remove.mutateAsync(r)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {isTeacher && <ResourceFormDialog open={formOpen} onOpenChange={setFormOpen} resource={editing} />}

      <Dialog open={Boolean(playing)} onOpenChange={(open) => !open && setPlaying(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{playing?.title}</DialogTitle>
            {playing?.description && <DialogDescription>{playing.description}</DialogDescription>}
          </DialogHeader>
          {playing?.youtubeVideoId && (
            <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
              <iframe
                src={youtubeEmbed(playing.youtubeVideoId)}
                title={playing.title}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
