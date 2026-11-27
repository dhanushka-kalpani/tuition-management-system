import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { DateRange } from './api';

/** Compact from/to date inputs with a clear button. */
export function DateRangeFilter({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input type="date" aria-label="From date" value={value.from ?? ''} max={value.to} onChange={(e) => onChange({ ...value, from: e.target.value })} className="h-9 w-40" />
      <span className="text-sm text-muted-foreground">to</span>
      <Input type="date" aria-label="To date" value={value.to ?? ''} min={value.from} onChange={(e) => onChange({ ...value, to: e.target.value })} className="h-9 w-40" />
      {(value.from || value.to) && (
        <Button variant="ghost" size="sm" onClick={() => onChange({})}>
          <X /> Clear
        </Button>
      )}
    </div>
  );
}
