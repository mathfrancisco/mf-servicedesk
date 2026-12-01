import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClientPicker } from '../components/ClientPicker';
import { Field } from '../components/Field';
import { EmptyState, ErrorState, LoadingState } from '../components/feedback';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { SearchInput } from '../components/SearchInput';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Select } from '../components/ui/input';
import { TicketForm } from '../features/tickets/TicketForm';
import { TicketsTable } from '../features/tickets/TicketsTable';
import { PRIORITIES, PRIORITY_LABEL, STATUS_LABEL, TICKET_STATUSES } from '../lib/format';
import { readEnum, readId, readPage, useClampPage, useListParams, useResource } from '../lib/hooks';
import { getTickets } from '../services/api-services';

const PAGE_SIZE = 10;

export function TicketsPage() {
  const navigate = useNavigate();
  const [sp, update] = useListParams();
  const page = readPage(sp);
  const status = readEnum(sp, 'status', TICKET_STATUSES);
  const priority = readEnum(sp, 'priority', PRIORITIES);
  const clientId = readId(sp, 'clientId');
  const search = (sp.get('search') ?? '').trim();

  const list = useResource(JSON.stringify([page, status, priority, clientId, search]), (signal) =>
    getTickets({ page, limit: PAGE_SIZE, search: search || undefined, status, priority, clientId }, signal),
  );
  useClampPage(list.data?.pagination, list.loading, page, update);

  const [creating, setCreating] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);
  const closeForm = () => {
    setCreating(false);
    requestAnimationFrame(() => newButton.current?.focus());
  };

  const hasFilters = Boolean(search || status || priority || clientId);
  const clearFilters = () => update({ search: undefined, status: undefined, priority: undefined, clientId: undefined });

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Chamados"
        description="Acompanhe e registre os chamados de atendimento."
        actions={
          <Button ref={newButton} onClick={() => setCreating(true)}>
            Novo chamado
          </Button>
        }
      />

      {creating && (
        <TicketForm
          onCancel={closeForm}
          onCreated={(ticket) => navigate(`/tickets/${ticket.id}`, { state: { notice: 'Chamado criado com sucesso.' } })}
        />
      )}

      <Card aria-label="Lista de chamados" aria-busy={list.loading}>
        <form role="search" aria-label="Filtrar chamados" className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => e.preventDefault()}>
          <SearchInput
            id="tickets-search"
            label="Buscar por título ou protocolo"
            value={search}
            onCommit={(v) => update({ search: v || undefined }, true)}
          />
          <Field id="tickets-status" label="Status">
            {(p) => (
              <Select {...p} value={status ?? ''} onChange={(e) => update({ status: e.target.value || undefined })}>
                <option value="">Todos</option>
                {TICKET_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id="tickets-priority" label="Prioridade">
            {(p) => (
              <Select {...p} value={priority ?? ''} onChange={(e) => update({ priority: e.target.value || undefined })}>
                <option value="">Todas</option>
                {PRIORITIES.map((v) => (
                  <option key={v} value={v}>
                    {PRIORITY_LABEL[v]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <ClientPicker
            id="tickets-client"
            label="Cliente"
            emptyLabel="Todos os clientes"
            activeOnly={false}
            value={clientId ?? null}
            onChange={(id) => update({ clientId: id ? String(id) : undefined })}
          />
          {hasFilters && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Button variant="secondary" onClick={clearFilters}>
                Limpar filtros
              </Button>
            </div>
          )}
        </form>

        <div className={list.loading && list.data ? 'mt-4 opacity-60' : 'mt-4'}>
          {list.error ? (
            <ErrorState error={list.error} onRetry={list.reload} title="Não foi possível carregar os chamados" />
          ) : !list.data ? (
            <LoadingState label="Carregando chamados…" />
          ) : list.data.data.length === 0 ? (
            hasFilters ? (
              <EmptyState title="Nenhum chamado encontrado">
                Ajuste os filtros ou{' '}
                <button type="button" onClick={clearFilters} className="font-semibold text-accent-strong underline">
                  limpe todos
                </button>
                .
              </EmptyState>
            ) : (
              <EmptyState title="Nenhum chamado registrado">Use "Novo chamado" para abrir o primeiro.</EmptyState>
            )
          ) : (
            <>
              <TicketsTable tickets={list.data.data} caption="Chamados" />
              <Pagination pagination={list.data.pagination} onPage={(p) => update({ page: String(p) })} />
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
