import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ErrorState, LoadingState } from '../../components/feedback';
import { useDocumentTitle } from '../../lib/hooks';
import { useAuth } from './AuthContext';

function Titled({ title }: { title: string }) {
  useDocumentTitle(title);
  return null;
}

export function RequireAuth() {
  const { status, error, retry, loggedOut } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <main className="mx-auto max-w-md p-6">
        <Titled title="Carregando" />
        <LoadingState label="Verificando sessão…" />
      </main>
    );
  }
  if (status === 'error') {
    return (
      <main className="mx-auto max-w-md p-6">
        <Titled title="Erro de conexão" />
        <ErrorState title="Não foi possível verificar sua sessão" error={error} onRetry={retry} />
      </main>
    );
  }
  if (status === 'anonymous' && loggedOut) return <Navigate to="/login" replace />;
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return <Outlet />;
}
