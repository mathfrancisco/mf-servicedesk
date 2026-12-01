import { useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Field } from '../components/Field';
import { EmptyState, ErrorMessage, ErrorState, LiveRegion, LoadingState, Notice } from '../components/feedback';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { SearchInput } from '../components/SearchInput';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Select } from '../components/ui/input';
import { useAuth } from '../features/auth/AuthContext';
import { ClientForm } from '../features/clients/ClientForm';
import { ClientsTable } from '../features/clients/ClientsTable';
import { readEnum, readPage, useAction, useClampPage, useListParams, useResource } from '../lib/hooks';
import { getClients, updateClient } from '../services/api-services';
import type { Client } from '../services/types';

const PAGE_SIZE = 10;
const ACTIVE_VALUES = ['true', 'false'] as const;

export function ClientsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [sp, update] = useListParams();
  const page = readPage(sp);
  const active = readEnum(sp, 'active', ACTIVE_VALUES);
  const search = (sp.get('search') ?? '').trim();

  const list = useResource(JSON.stringify([page, active, search]), (signal) =>
    getClients({ page, limit: PAGE_SIZE, search: search || undefined, active }, signal),
  );
  useClampPage(list.data?.pagination, list.loading, page, update);

  const [form, setForm] = useState<'new' | Client | null>(null);
  const [notice, setNotice] = useState('');
  const [toDeactivate, setToDeactivate] = useState<Client | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const toggle = useAction();
  const newButton = useRef<HTMLButtonElement>(null);

  const closeForm = () => {
    setForm(null);
    requestAnimationFrame(() => newButton.current?.focus());
  };

  const setActive = async (client: Client, next: boolean) => {
    setPendingId(client.id);
    const result = await toggle.run(() => updateClient(client.id, { active: next }));
    setPendingId(null);
    if (!result.ok) return false;
    setNotice(`Cliente "${client.name}" ${next ? 'reativado' : 'desativado'}.`);
    list.reload();
    return true;
  };

  const hasFilters = Boolean(search || active);
  const clearFilters = () => update({ search: undefined, active: undefined });

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Clientes"
        description="Cadastro de clientes atendidos."
        actions={
          isAdmin && (
            <Button
              ref={newButton}
              onClick={() => {
                setNotice('');
                setForm('new');
              }}
            >
              Novo cliente
            </Button>
          )
        }
      />

      <LiveRegion>{notice && <Notice tone="success">{notice}</Notice>}</LiveRegion>
      {!toDeactivate && toggle.error ? <ErrorMessage error={toggle.error} /> : null}

      {isAdmin && form && (
        <ClientForm
          key={form === 'new' ? 'new' : form.id}
          client={form === 'new' ? undefined : form}
          onCancel={closeForm}
          onSaved={(saved) => {
            setNotice(form === 'new' ? `Cliente "${saved.name}" cadastrado.` : `Cliente "${saved.name}" atualizado.`);
            closeForm();
            list.reload();
          }}
        />
      )}

      <Card aria-label="Lista de clientes" aria-busy={list.loading}>
        <form role="search" aria-label="Filtrar clientes" className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end" onSubmit={(e) => e.preventDefault()}>
          <SearchInput id="clients-search" label="Buscar por nome" value={search} onCommit={(v) => update({ search: v || undefined }, true)} />
          <Field id="clients-active" label="Situação">
            {(p) => (
              <Select {...p} value={active ?? ''} onChange={(e) => update({ active: e.target.value || undefined })}>
                <option value="">Todos</option>
                <option value="true">Ativos</option>
                <option value="false">Inativos</option>
              </Select>
            )}
          </Field>
          {hasFilters && (
            <Button variant="secondary" onClick={clearFilters}>
              Limpar filtros
            </Button>
          )}
        </form>

        <div className={list.loading && list.data ? 'mt-4 opacity-60' : 'mt-4'}>
          {list.error ? (
            <ErrorState error={list.error} onRetry={list.reload} title="Não foi possível carregar os clientes" />
          ) : !list.data ? (
            <LoadingState label="Carregando clientes…" />
          ) : list.data.data.length === 0 ? (
            hasFilters ? (
              <EmptyState title="Nenhum cliente encontrado">
                Ajuste a busca ou{' '}
                <button type="button" onClick={clearFilters} className="font-semibold text-accent-strong underline">
                  limpe os filtros
                </button>
                .
              </EmptyState>
            ) : (
              <EmptyState title="Nenhum cliente cadastrado">
                {isAdmin ? 'Use "Novo cliente" para cadastrar o primeiro.' : 'Peça a um administrador para cadastrar clientes.'}
              </EmptyState>
            )
          ) : (
            <>
              <ClientsTable
                clients={list.data.data}
                actions={
                  isAdmin
                    ? {
                        pendingId,
                        onEdit: (c) => {
                          setNotice('');
                          setForm(c);
                        },
                        onDeactivate: (c) => {
                          toggle.clearError();
                          setToDeactivate(c);
                        },
                        onReactivate: (c) => {
                          setNotice('');
                          void setActive(c, true);
                        },
                      }
                    : undefined
                }
              />
              <Pagination pagination={list.data.pagination} onPage={(p) => update({ page: String(p) })} />
            </>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={toDeactivate !== null}
        onOpenChange={(open) => {
          if (open) return;
          setToDeactivate(null);
          toggle.clearError();
        }}
        title="Desativar cliente?"
        description={`"${toDeactivate?.name ?? ''}" deixará de aparecer ao abrir novos chamados. Os chamados existentes são mantidos e você pode reativar o cliente depois.`}
        confirmLabel="Desativar"
        variant="danger"
        pending={toggle.pending}
        error={toggle.error}
        onConfirm={async () => {
          if (toDeactivate && (await setActive(toDeactivate, false))) setToDeactivate(null);
        }}
      />
    </div>
  );
}
