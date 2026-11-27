import { Check, ChevronsUpDown, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useStudentOptions } from '@/hooks/use-student-options';
import { cn } from '@/utils/cn';

interface StudentMultiSelectProps {
  value: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
}

/** Searchable multi-select of active students (used for "share with selected students"). */
export function StudentMultiSelect({ value, onChange, placeholder = 'Select students' }: StudentMultiSelectProps) {
  const { data: students = [] } = useStudentOptions();
  const [search, setSearch] = useState('');
  const active = useMemo(() => students.filter((s) => s.status === 'active'), [students]);
  const filtered = active.filter((s) => `${s.fullName} ${s.studentCode}`.toLowerCase().includes(search.toLowerCase()));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-between font-normal">
          <span className="flex items-center gap-2 truncate">
            <Users className="h-4 w-4 text-muted-foreground" />
            {value.length ? `${value.length} student${value.length > 1 ? 's' : ''} selected` : placeholder}
          </span>
          <ChevronsUpDown className="h-4 w-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-72 p-2" align="start">
        <Input placeholder="Search students…" value={search} onChange={(e) => setSearch(e.target.value)} className="mb-2 h-9" />
        <div className="mb-2 flex justify-between px-1 text-xs">
          <button type="button" className="text-primary hover:underline" onClick={() => onChange(active.map((s) => s.id))}>
            Select all
          </button>
          <button type="button" className="text-muted-foreground hover:underline" onClick={() => onChange([])}>
            Clear
          </button>
        </div>
        <div className="max-h-60 overflow-y-auto scrollbar-thin">
          {filtered.length === 0 && <p className="px-2 py-4 text-center text-sm text-muted-foreground">No students found</p>}
          {filtered.map((student) => {
            const selected = value.includes(student.id);
            return (
              <button
                type="button"
                key={student.id}
                onClick={() => toggle(student.id)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
              >
                <span className={cn('flex h-4 w-4 items-center justify-center rounded border', selected && 'border-primary bg-primary text-primary-foreground')}>
                  {selected && <Check className="h-3 w-3" />}
                </span>
                <span className="flex-1 truncate">{student.fullName}</span>
                <span className="text-xs text-muted-foreground">{student.studentCode}</span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
