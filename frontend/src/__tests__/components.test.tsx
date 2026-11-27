import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { StatusBadge } from '@/components/status-badge';
import { EmptyState } from '@/components/states';
import { AuthProvider } from '@/contexts/auth-context';
import { RequireRole } from '@/routes/guards';

describe('StatusBadge', () => {
  it.each([
    ['partially-paid', 'Partially paid'],
    ['overdue', 'Overdue'],
    ['evaluated', 'Evaluated'],
    ['late', 'Late'],
  ] as const)('renders %s as "%s"', (status, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe('EmptyState', () => {
  it('shows title, description and action', () => {
    render(<EmptyState title="No students yet" description="Register one" action={<button>Add</button>} />);
    expect(screen.getByText('No students yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });
});

describe('RequireRole', () => {
  const renderWithUser = (user: object | null, path: string) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['auth', 'me'], user);
    return render(
      <QueryClientProvider client={client}>
        <AuthProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/login" element={<p>Login page</p>} />
              <Route path="/teacher" element={<RequireRole role="teacher" />}>
                <Route index element={<p>Teacher area</p>} />
              </Route>
              <Route path="/student" element={<RequireRole role="student" />}>
                <Route index element={<p>Student area</p>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );
  };

  it('redirects anonymous visitors to the login page', () => {
    renderWithUser(null, '/teacher');
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('keeps students out of the teacher area', () => {
    renderWithUser({ userId: 's1', role: 'student', email: 's@example.com', name: 'S', hasPassword: true }, '/teacher');
    expect(screen.getByText('Student area')).toBeInTheDocument();
  });

  it('lets the teacher into the teacher area', () => {
    renderWithUser({ userId: 'teacher', role: 'teacher', email: 't@example.com', name: 'T', hasPassword: false }, '/teacher');
    expect(screen.getByText('Teacher area')).toBeInTheDocument();
  });
});
