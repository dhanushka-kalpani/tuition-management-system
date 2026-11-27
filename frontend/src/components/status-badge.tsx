import { Badge, type BadgeProps } from '@/components/ui/badge';
import type { AttendanceStatus, ChargeStatus, ClassDisplayStatus, StudentStatus, SubmissionStatus } from '@/types/api';

type Status = SubmissionStatus | ChargeStatus | AttendanceStatus | ClassDisplayStatus | StudentStatus;

const STYLES: Record<Status, { label: string; variant: BadgeProps['variant'] }> = {
  // assignments
  pending: { label: 'Pending', variant: 'secondary' },
  submitted: { label: 'Submitted', variant: 'default' },
  late: { label: 'Late', variant: 'warning' },
  evaluated: { label: 'Evaluated', variant: 'success' },
  // payments
  paid: { label: 'Paid', variant: 'success' },
  'partially-paid': { label: 'Partially paid', variant: 'warning' },
  overdue: { label: 'Overdue', variant: 'destructive' },
  // attendance
  present: { label: 'Present', variant: 'success' },
  absent: { label: 'Absent', variant: 'destructive' },
  // classes
  scheduled: { label: 'Scheduled', variant: 'default' },
  cancelled: { label: 'Cancelled', variant: 'destructive' },
  completed: { label: 'Completed', variant: 'secondary' },
  // students
  active: { label: 'Active', variant: 'success' },
  inactive: { label: 'Inactive', variant: 'secondary' },
};

/** Consistent colour + label for every status value in the app. */
export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const style = STYLES[status] ?? { label: status, variant: 'secondary' as const };
  return (
    <Badge variant={style.variant} className={className}>
      {style.label}
    </Badge>
  );
}
