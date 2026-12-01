import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { useDocumentTitle } from '../lib/hooks';

export function NotFoundPage() {
  useDocumentTitle('Página não encontrada');
  return (
    <main className="mx-auto grid max-w-md justify-items-start gap-3 p-6 pt-20">
      <h1 id="page-title" className="text-2xl font-bold tracking-tight">
        Página não encontrada
      </h1>
      <p className="text-muted">O endereço acessado não existe.</p>
      <Button asChild>
        <Link to="/dashboard">Ir para o painel</Link>
      </Button>
    </main>
  );
}
