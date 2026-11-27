import { useEffect, useState, type FormEvent } from 'react';
import { FileDropzone, DOCUMENT_ACCEPT } from '@/components/file-dropzone';
import { FormField } from '@/components/form-field';
import { StudentMultiSelect } from '@/components/student-multi-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api, toFormData } from '@/services/api-client';
import type { Resource, ResourceType } from '@/types/api';
import { RESOURCE_TYPE_OPTIONS, RESOURCE_TYPES } from './resource-meta';

interface ResourceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided the dialog edits this resource; otherwise it creates a new one. */
  resource?: Resource | null;
}

interface FormState {
  title: string;
  description: string;
  type: ResourceType;
  topic: string;
  lesson: string;
  url: string;
  audience: 'all' | 'selected';
  studentIds: string[];
}

const EMPTY: FormState = { title: '', description: '', type: 'pdf', topic: '', lesson: '', url: '', audience: 'all', studentIds: [] };

/** Create/edit a learning resource. Files are sent as multipart (`file` field). */
export function ResourceFormDialog({ open, onOpenChange, resource }: ResourceFormDialogProps) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [files, setFiles] = useState<File[]>([]);
  const isEdit = Boolean(resource);

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setForm(
      resource
        ? {
            title: resource.title,
            description: resource.description ?? '',
            type: resource.type,
            topic: resource.topic ?? '',
            lesson: resource.lesson ?? '',
            url: resource.url ?? '',
            audience: resource.audience,
            studentIds: resource.studentIds,
          }
        : EMPTY,
    );
  }, [open, resource]);

  const meta = RESOURCE_TYPES[form.type];
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }));

  const save = useApiMutation({
    mutationFn: () => {
      const fields = {
        title: form.title,
        description: form.description,
        type: form.type,
        topic: form.topic,
        lesson: form.lesson,
        url: form.url,
        audience: form.audience,
        studentIds: form.audience === 'selected' ? form.studentIds : [],
      };
      const body = toFormData(fields, { file: meta.needsFile ? files[0] : undefined });
      return resource ? api.upload<Resource>(`/resources/${resource.id}`, body, 'PATCH') : api.upload<Resource>('/resources', body);
    },
    invalidate: [['resources'], ['dashboard']],
    successMessage: isEdit ? 'Resource updated' : 'Resource shared',
    onSuccess: () => onOpenChange(false),
  });

  const hasExistingFile = Boolean(resource?.file) && resource?.type === form.type;
  const missingContent = meta.needsFile ? files.length === 0 && !hasExistingFile && !form.url : !form.url;
  const missingAudience = form.audience === 'selected' && form.studentIds.length === 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit resource' : 'Add resource'}</DialogTitle>
          <DialogDescription>Share documents, videos and links with your students.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormField label="Title" htmlFor="resource-title" required>
            <Input id="resource-title" value={form.title} onChange={(e) => set('title', e.target.value)} required minLength={2} maxLength={150} />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Type" required>
              <Select value={form.type} onValueChange={(value) => set('type', value as ResourceType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RESOURCE_TYPE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Topic" htmlFor="resource-topic" hint="e.g. Algebra">
              <Input id="resource-topic" value={form.topic} onChange={(e) => set('topic', e.target.value)} maxLength={80} />
            </FormField>
          </div>

          <FormField label="Lesson" htmlFor="resource-lesson" hint="Optional – e.g. Quadratic equations">
            <Input id="resource-lesson" value={form.lesson} onChange={(e) => set('lesson', e.target.value)} maxLength={80} />
          </FormField>

          <FormField label="Description" htmlFor="resource-description">
            <Textarea id="resource-description" value={form.description} onChange={(e) => set('description', e.target.value)} rows={3} maxLength={2000} />
          </FormField>

          {meta.needsFile ? (
            <FormField label="File" hint={hasExistingFile ? `Current file: ${resource!.file!.name}. Upload a new one to replace it.` : undefined} required={!hasExistingFile}>
              <FileDropzone files={files} onChange={setFiles} accept={DOCUMENT_ACCEPT} />
            </FormField>
          ) : (
            <FormField label={form.type === 'youtube' ? 'YouTube URL' : 'URL'} htmlFor="resource-url" required>
              <Input
                id="resource-url"
                type="url"
                value={form.url}
                onChange={(e) => set('url', e.target.value)}
                placeholder={form.type === 'youtube' ? 'https://www.youtube.com/watch?v=…' : 'https://…'}
                required
              />
            </FormField>
          )}

          <FormField label="Share with">
            <Select value={form.audience} onValueChange={(value) => set('audience', value as 'all' | 'selected')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All students</SelectItem>
                <SelectItem value="selected">Selected students</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          {form.audience === 'selected' && <StudentMultiSelect value={form.studentIds} onChange={(ids) => set('studentIds', ids)} />}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending || missingContent || missingAudience || form.title.trim().length < 2}>
              {save.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Share resource'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
