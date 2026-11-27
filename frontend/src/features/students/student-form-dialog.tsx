import { Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import type { Student, StudentInput } from '@/types/api';
import { todayKey } from '@/utils/format';

interface StudentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided the dialog edits this student; otherwise it registers a new one. */
  student?: Student;
  onRegistered?: (result: { student: Student; temporaryPassword?: string }) => void;
}

const EMPTY: StudentInput = { fullName: '', email: '', phone: '', grade: '', school: '', guardianName: '', guardianPhone: '', address: '', notes: '', enrollmentDate: todayKey(), password: '' };

/** Register / edit student form. Empty optional fields are omitted from the request. */
export function StudentFormDialog({ open, onOpenChange, student, onRegistered }: StudentFormDialogProps) {
  const [values, setValues] = useState<StudentInput>(EMPTY);
  const editing = Boolean(student);

  useEffect(() => {
    if (open) setValues(student ? { ...EMPTY, ...student, password: '' } : { ...EMPTY, enrollmentDate: todayKey() });
  }, [open, student]);

  const set = (key: keyof StudentInput) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  type SaveResult = Student | { student: Student; temporaryPassword?: string };
  const save = useApiMutation<SaveResult, StudentInput>({
    mutationFn: (input) => {
      const payload = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== '' && v !== undefined));
      if (editing) {
        const { fullName, email, phone, grade, school, guardianName, guardianPhone, address, notes, enrollmentDate } = input;
        return api.patch<Student>(`/students/${student!.id}`, { fullName, email, phone, grade, school, guardianName, guardianPhone, address, notes, enrollmentDate });
      }
      return api.post<{ student: Student; temporaryPassword?: string }>('/students', payload);
    },
    invalidate: [['students'], ['dashboard']],
    successMessage: editing ? 'Student updated' : 'Student registered',
    onSuccess: (result) => {
      onOpenChange(false);
      if ('student' in result) onRegistered?.(result);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(values);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit student' : 'Register student'}</DialogTitle>
          <DialogDescription>
            {editing ? 'Update the student’s details.' : 'A unique student ID is assigned automatically. The student can sign in with Google (using this email) or a password.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full name" htmlFor="fullName" required>
              <Input id="fullName" value={values.fullName} onChange={set('fullName')} required minLength={2} />
            </FormField>
            <FormField label="Email address" htmlFor="email" required>
              <Input id="email" type="email" value={values.email} onChange={set('email')} required />
            </FormField>
            <FormField label="Contact number" htmlFor="phone">
              <Input id="phone" type="tel" value={values.phone} onChange={set('phone')} placeholder="+94 77 123 4567" />
            </FormField>
            <FormField label="Enrollment date" htmlFor="enrollmentDate">
              <Input id="enrollmentDate" type="date" value={values.enrollmentDate} onChange={set('enrollmentDate')} />
            </FormField>
            <FormField label="Grade / class" htmlFor="grade">
              <Input id="grade" value={values.grade} onChange={set('grade')} placeholder="Grade 11" />
            </FormField>
            <FormField label="School" htmlFor="school">
              <Input id="school" value={values.school} onChange={set('school')} />
            </FormField>
            <FormField label="Guardian name" htmlFor="guardianName">
              <Input id="guardianName" value={values.guardianName} onChange={set('guardianName')} />
            </FormField>
            <FormField label="Guardian phone" htmlFor="guardianPhone">
              <Input id="guardianPhone" type="tel" value={values.guardianPhone} onChange={set('guardianPhone')} />
            </FormField>
          </div>
          <FormField label="Address" htmlFor="address">
            <Input id="address" value={values.address} onChange={set('address')} />
          </FormField>
          <FormField label="Notes" htmlFor="notes">
            <Textarea id="notes" value={values.notes} onChange={set('notes')} rows={2} />
          </FormField>
          {!editing && (
            <FormField label="Initial password" htmlFor="password" hint="Optional. Leave empty to generate a temporary password you can share with the student.">
              <Input id="password" type="password" value={values.password} onChange={set('password')} minLength={8} autoComplete="new-password" />
            </FormField>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="animate-spin" />}
              {editing ? 'Save changes' : 'Register student'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
