import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { apiUrl } from '@/services/api-client';
import { cn } from '@/utils/cn';
import { initials } from '@/utils/format';

interface StudentAvatarProps {
  studentId?: string;
  name: string;
  hasAvatar?: boolean;
  className?: string;
  /** Bumps the image URL after an upload so the browser refetches it. */
  version?: string;
}

export function StudentAvatar({ studentId, name, hasAvatar, className, version }: StudentAvatarProps) {
  return (
    <Avatar className={cn('h-9 w-9', className)}>
      {hasAvatar && studentId && <AvatarImage src={apiUrl(`/students/${studentId}/avatar`, version ? { v: version } : undefined)} alt={name} />}
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}
