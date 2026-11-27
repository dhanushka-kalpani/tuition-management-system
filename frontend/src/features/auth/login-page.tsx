import { useQuery } from '@tanstack/react-query';
import { BarChart3, CalendarCheck, GraduationCap, KeyRound, Loader2, MessageSquare, ShieldCheck, UserCog, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/contexts/auth-context';
import { errorMessage } from '@/hooks/use-api-mutation';
import { ThemeToggle } from '@/layouts/components/theme-toggle';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { LoginOptions } from '@/types/api';

/** Messages for the `?error=` codes the backend sends after a failed Google sign-in. */
const GOOGLE_ERRORS: Record<string, string> = {
  not_registered: 'This Google account is not registered. Ask your teacher to add your email address.',
  account_inactive: 'Your account has been deactivated. Please contact your teacher.',
  email_unverified: 'Your Google email address is not verified.',
  google_cancelled: 'Google sign-in was cancelled.',
  invalid_state: 'Your sign-in session expired. Please try again.',
  google_failed: 'Google sign-in failed. Please try again.',
};

const FEATURES = [
  { icon: BarChart3, text: 'Track marks and progress with clear analytics' },
  { icon: CalendarCheck, text: 'Attendance, schedules and reminders in one place' },
  { icon: MessageSquare, text: 'Real-time messaging between teacher and students' },
  { icon: ShieldCheck, text: 'Data stored securely in the teacher’s Google Drive' },
];

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.07H2.18A11 11 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.6 10.6 0 0 0 12 1 11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
    </svg>
  );
}

export default function LoginPage() {
  const { user, isLoading, loginWithPassword, devLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { data: options } = useQuery({ queryKey: queryKeys.loginOptions, queryFn: () => api.get<LoginOptions>('/auth/options') });

  const googleError = params.get('error');
  const from = (location.state as { from?: string } | null)?.from;

  if (!isLoading && user) return <Navigate to={from?.startsWith(`/${user.role}`) ? from : `/${user.role}`} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const signedIn = await loginWithPassword(identifier.trim(), password);
      navigate(`/${signedIn.role}`, { replace: true });
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const demo = async (role: 'teacher' | 'student') => {
    try {
      const signedIn = await devLogin(role);
      navigate(`/${signedIn.role}`, { replace: true });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-teal-400/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <GraduationCap className="h-6 w-6" />
          </div>
          <span className="text-lg font-semibold">Smart Tuition</span>
        </div>
        <div className="relative space-y-8">
          <div className="space-y-3">
            <h1 className="text-4xl font-semibold leading-tight">Everything your tuition class needs, in one place.</h1>
            <p className="max-w-md text-indigo-100">Manage students, marks, attendance, assignments, schedules and fees — and give every student a clear view of their progress.</p>
          </div>
          <ul className="space-y-4">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-indigo-50">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-indigo-200">© {new Date().getFullYear()} Smart Tuition Class Management</p>
      </div>

      {/* Sign-in panel */}
      <div className="relative flex items-center justify-center p-6 sm:p-12">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-md space-y-6 animate-fade-in">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="text-lg font-semibold">Smart Tuition</span>
          </div>

          <div className="space-y-1">
            <h2 className="text-2xl font-semibold tracking-tight">Welcome back</h2>
            <p className="text-sm text-muted-foreground">Sign in to continue to your dashboard.</p>
          </div>

          {googleError && (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              {GOOGLE_ERRORS[googleError] ?? 'Sign-in failed. Please try again.'}
            </div>
          )}

          {options?.googleEnabled && (
            <div className="grid gap-2">
              <Button asChild variant="outline" size="lg">
                <a href="/api/auth/google?as=student">
                  <GoogleIcon /> Continue with Google
                </a>
              </Button>
              <a href="/api/auth/google?as=teacher" className="text-center text-xs text-muted-foreground hover:text-primary hover:underline">
                Teacher? Sign in with Google to connect Drive storage
              </a>
            </div>
          )}

          {options?.googleEnabled && (
            <div className="flex items-center gap-3">
              <Separator className="flex-1" />
              <span className="text-xs uppercase text-muted-foreground">or students sign in with</span>
              <Separator className="flex-1" />
            </div>
          )}

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="h-4 w-4 text-primary" /> Student sign-in
              </CardTitle>
              <CardDescription>Use the email or student ID and password from your teacher.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={submit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="identifier">Email or student ID</Label>
                  <Input id="identifier" autoComplete="username" placeholder="you@example.com or STU-0001" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                {formError && <p className="text-sm text-destructive">{formError}</p>}
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting && <Loader2 className="animate-spin" />} Sign in
                </Button>
              </form>
            </CardContent>
          </Card>

          {options?.devLoginEnabled && (
            <div className="space-y-2 rounded-xl border border-dashed border-warning/50 bg-warning/5 p-4">
              <p className="text-xs font-medium text-muted-foreground">Development mode — sign in without credentials</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => demo('teacher')}>
                  <UserCog /> Demo teacher
                </Button>
                <Button variant="secondary" onClick={() => demo('student')}>
                  <Users /> Demo student
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
