import { Link } from 'react-router-dom';
import { PriorityBadge, StatusBadge } from '../../components/badges';
import { formatDateTime } from '../../lib/format';
import type { Ticket } from '../../services/types';

export function TicketsTable({ tickets, caption }: { tickets: Ticket[]; caption: string }) {
  return (
    <table className="data-table">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Protocolo</th>
          <th scope="col">Título</th>
          <th scope="col">Cliente</th>
          <th scope="col">Status</th>
          <th scope="col">Prioridade</th>
          <th scope="col">Criado em</th>
        </tr>
      </thead>
      <tbody>
        {tickets.map((t) => (
          <tr key={t.id}>
            <td data-label="Protocolo" className="tabular nowrap">
              #{t.id}
            </td>
            <td data-label="Título">
              <Link to={`/tickets/${t.id}`} className="font-semibold text-accent-strong underline underline-offset-2">
                {t.title}
              </Link>
            </td>
            <td data-label="Cliente">{t.client.name}</td>
            <td data-label="Status">
              <StatusBadge status={t.status} />
            </td>
            <td data-label="Prioridade">
              <PriorityBadge priority={t.priority} />
            </td>
            <td data-label="Criado em" className="tabular nowrap">
              {formatDateTime(t.createdAt)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
