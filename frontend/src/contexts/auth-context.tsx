import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, type ReactNode } from 'react';
import { api, ApiError, SESSION_EXPIRED_EVENT } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { CurrentUser } from '@/types/api';

interface AuthContextValue {
  user: CurrentUser | null;
  isLoading: boolean;
  loginWithPassword: (identifier: string, password: string) => Promise<CurrentUser>;
  devLogin: (role: 'teacher' | 'student') => Promise<CurrentUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<unknown>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Holds the signed-in user. The session itself is an httpOnly cookie managed
 * by the backend; here we only cache the result of GET /auth/me.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      try {
        return await api.get<CurrentUser>('/auth/me');
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const setSession = useCallback(
    (user: CurrentUser | null) => {
      // Update the session query in place (clearing it would detach this provider's observer
      // and leave a stale user), then drop every other cached query so one user's data is
      // never shown to another.
      queryClient.setQueryData(queryKeys.me, user);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== queryKeys.me[0] || query.queryKey[1] !== queryKeys.me[1] });
    },
    [queryClient],
  );

  // Any 401 from the API (expired session, deactivated account) signs the user out.
  useEffect(() => {
    const onExpired = () => setSession(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [setSession]);

  const loginWithPassword = useCallback(
    async (identifier: string, password: string) => {
      const user = await api.post<CurrentUser>('/auth/login', { identifier, password });
      setSession(user);
      return user;
    },
    [setSession],
  );

  const devLogin = useCallback(
    async (role: 'teacher' | 'student') => {
      const user = await api.post<CurrentUser>('/auth/dev-login', { role });
      setSession(user);
      return user;
    },
    [setSession],
  );

  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined);
    setSession(null);
  }, [setSession]);

  return (
    <AuthContext.Provider value={{ user: data ?? null, isLoading, loginWithPassword, devLogin, logout, refresh: refetch }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
