import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { PageSkeleton } from '@/components/states';
import { useAuth } from '@/contexts/auth-context';
import type { Role } from '@/types/api';

/** Renders child routes only for a signed-in user with the given role; otherwise redirects. */
export function RequireRole({ role }: { role: Role }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="p-6">
        <PageSkeleton />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.role !== role) return <Navigate to={`/${user.role}`} replace />;
  return <Outlet />;
}

/** Sends signed-in users from "/" or "/login" to their own dashboard. */
export function HomeRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  return <Navigate to={user ? `/${user.role}` : '/login'} replace />;
}
