import type { Pagination as PaginationData } from '../services/types';
import { Button } from './ui/button';

export function Pagination({ pagination, onPage }: { pagination: PaginationData; onPage: (page: number) => void }) {
  const { page, limit, total, totalPages } = pagination;
  if (total === 0) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  return (
    <nav aria-label="Paginação" className="flex flex-wrap items-center justify-between gap-3 pt-3">
      <p aria-live="polite" className="text-sm text-muted tabular">
        Exibindo {from}–{to} de {total} · Página {page} de {totalPages}
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Anterior
        </Button>
        <Button variant="secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Próxima
        </Button>
      </div>
    </nav>
  );
}
