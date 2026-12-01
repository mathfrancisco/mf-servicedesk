import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/feedback';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Card, CardTitle } from '../components/ui/card';
import { PriorityDistribution } from '../features/dashboard/PriorityDistribution';
import { TicketsTable } from '../features/tickets/TicketsTable';
import { formatNumber, formatTime } from '../lib/format';
import { useResource } from '../lib/hooks';
import { getDashboard, getTickets } from '../services/api-services';

const counters = [
  { key: 'totalTickets', label: 'Total de chamados', bar: 'bg-secondary' },
  { key: 'openTickets', label: 'Abertos', bar: 'bg-accent' },
  { key: 'inProgressTickets', label: 'Em andamento', bar: 'bg-warning' },
  { key: 'resolvedTickets', label: 'Resolvidos', bar: 'bg-success' },
] as const;

export function DashboardPage() {
  const stats = useResource('dashboard', (signal) => getDashboard(signal));
  const recent = useResource('recent', (signal) => getTickets({ page: 1, limit: 5 }, signal));
  const refresh = () => {
    stats.reload();
    recent.reload();
  };

  // Rebusca ao voltar para a janela (o painel não deve ficar desatualizado).
  useEffect(() => {
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  });

  const busy = stats.loading || recent.loading;
  const updatedAt = stats.updatedAt;
  const data = stats.data;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Painel"
        description="Visão geral dos chamados."
        actions={
          <Button variant="secondary" onClick={refresh} disabled={busy}>
            {busy ? 'Atualizando…' : 'Atualizar'}
          </Button>
        }
      />
      <p aria-live="polite" className="-mt-4 text-xs text-muted">
        {updatedAt && !busy ? `Atualizado às ${formatTime(updatedAt)}.` : ''}
      </p>

      {stats.error ? (
        <ErrorState error={stats.error} onRetry={stats.reload} title="Não foi possível carregar os indicadores" />
      ) : !data ? (
        <LoadingState label="Carregando indicadores…" />
      ) : (
        <>
          <section aria-labelledby="indicadores">
            <h2 id="indicadores" className="sr-only">
              Indicadores
            </h2>
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {counters.map((c) => (
                <div key={c.key} className="flex overflow-hidden rounded-lg border border-line bg-surface">
                  <span className={`w-1.5 shrink-0 ${c.bar}`} aria-hidden="true" />
                  <div className="p-4">
                    <dt className="text-sm font-medium text-muted">{c.label}</dt>
                    <dd className="mt-1 text-3xl font-bold tabular">{data[c.key]}</dd>
                  </div>
                </div>
              ))}
            </dl>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-line bg-surface p-4">
                <dt className="text-sm font-medium text-muted">Taxa de resolução</dt>
                <dd className="mt-1 text-2xl font-bold tabular">{formatNumber(data.resolutionRate)}%</dd>
              </div>
              <div className="rounded-lg border border-line bg-surface p-4">
                <dt className="text-sm font-medium text-muted">Tempo médio de resolução</dt>
                <dd className="mt-1 text-2xl font-bold tabular">
                  {data.averageResolutionHours === null ? 'Sem dados' : `${formatNumber(data.averageResolutionHours)} h`}
                </dd>
              </div>
            </dl>
          </section>

          <div className="grid gap-6">
            <Card aria-labelledby="distribuicao">
              <CardTitle id="distribuicao" className="mb-4">
                Chamados por prioridade
              </CardTitle>
              <PriorityDistribution counts={data.byPriority} />
            </Card>

            <Card aria-labelledby="recentes" aria-busy={recent.loading}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <CardTitle id="recentes">Chamados recentes</CardTitle>
                <Link to="/tickets" className="text-sm font-semibold text-accent-strong underline underline-offset-2">
                  Ver todos
                </Link>
              </div>
              {recent.error ? (
                <ErrorState error={recent.error} onRetry={recent.reload} title="Não foi possível carregar os chamados recentes" />
              ) : !recent.data ? (
                <LoadingState label="Carregando chamados…" />
              ) : recent.data.data.length === 0 ? (
                <EmptyState title="Nenhum chamado registrado ainda">
                  <Link to="/tickets" className="font-semibold text-accent-strong underline">
                    Abrir o primeiro chamado
                  </Link>
                </EmptyState>
              ) : (
                <TicketsTable tickets={recent.data.data} caption="Cinco chamados mais recentes" />
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
