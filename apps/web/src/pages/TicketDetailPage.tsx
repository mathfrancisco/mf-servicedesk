import { useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { PriorityBadge, StatusBadge } from '../components/badges';
import { EmptyState, ErrorState, LiveRegion, LoadingState, Notice } from '../components/feedback';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Card, CardTitle } from '../components/ui/card';
import { StatusActions } from '../features/tickets/StatusActions';
import { TicketEditForm } from '../features/tickets/TicketEditForm';
import { isCode } from '../lib/errors';
import { STATUS_LABEL, formatDateTime } from '../lib/format';
import { useResource } from '../lib/hooks';
import { getTicket } from '../services/api-services';

export function TicketDetailPage() {
  const { id: raw } = useParams();
  const id = Number(raw);
  // key: ao trocar de chamado, nada do anterior é reaproveitado.
  return Number.isInteger(id) && id > 0 ? <TicketDetail key={id} id={id} /> : <TicketMissing id={raw ?? ''} />;
}

function TicketMissing({ id }: { id: string }) {
  return (
    <div className="grid gap-5">
      <PageHeader title="Chamado não encontrado" documentTitle={`Chamado ${id} não encontrado`} />
      <Card aria-label="Chamado não encontrado">
        <EmptyState title="Esse chamado não existe">
          <Button asChild className="mt-2">
            <Link to="/tickets">Voltar para a lista de chamados</Link>
          </Button>
        </EmptyState>
      </Card>
    </div>
  );
}

function TicketDetail({ id }: { id: number }) {
  const location = useLocation();
  const ticketRes = useResource(`ticket:${id}`, (signal) => getTicket(id, signal));
  const [notice, setNotice] = useState<string>((location.state as { notice?: string } | null)?.notice ?? '');
  const ticket = ticketRes.data;

  if (isCode(ticketRes.error, 'TICKET_NOT_FOUND')) return <TicketMissing id={String(id)} />;

  return (
    <div className="grid gap-5">
      <PageHeader
        title={`Chamado #${id}`}
        description={ticket?.title}
        documentTitle={`Chamado #${id}`}
        actions={
          <Button variant="secondary" asChild>
            <Link to="/tickets">Voltar para a lista</Link>
          </Button>
        }
      />
      <LiveRegion>{notice && <Notice tone="success">{notice}</Notice>}</LiveRegion>

      {!ticket ? (
        ticketRes.error ? (
          <ErrorState error={ticketRes.error} onRetry={ticketRes.reload} title="Não foi possível carregar o chamado" />
        ) : (
          <LoadingState label="Carregando chamado…" />
        )
      ) : (
        <>
          {ticketRes.error ? (
            <ErrorState error={ticketRes.error} onRetry={ticketRes.reload} title="Não foi possível atualizar o chamado" />
          ) : null}

          <Card aria-labelledby="detalhes" aria-busy={ticketRes.loading}>
            <CardTitle id="detalhes" className="mb-4">
              Detalhes
            </CardTitle>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Item label="Título" wide>
                {ticket.title}
              </Item>
              <Item label="Status">
                <StatusBadge status={ticket.status} />
              </Item>
              <Item label="Prioridade">
                <PriorityBadge priority={ticket.priority} />
              </Item>
              <Item label="Cliente">{ticket.client.name}</Item>
              <Item label="Aberto por">{ticket.author.name}</Item>
              <Item label="Criado em">{formatDateTime(ticket.createdAt)}</Item>
              <Item label="Atualizado em">{formatDateTime(ticket.updatedAt)}</Item>
              <Item label="Resolvido em">{formatDateTime(ticket.resolvedAt)}</Item>
              <Item label="Descrição" wide>
                <span className="whitespace-pre-wrap">{ticket.description}</span>
              </Item>
            </dl>
          </Card>

          <StatusActions
            ticket={ticket}
            disabled={ticketRes.loading}
            onChanged={(status) => {
              setNotice(`Status alterado para "${STATUS_LABEL[status]}".`);
              ticketRes.reload();
            }}
            onConflict={() => {
              setNotice('');
              ticketRes.reload();
            }}
          />

          <TicketEditForm
            ticket={ticket}
            onSaved={() => {
              setNotice('Alterações salvas.');
              ticketRes.reload();
            }}
          />
        </>
      )}
    </div>
  );
}

function Item({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-sm font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
