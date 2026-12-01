import { ActiveBadge } from '../../components/badges';
import { Button } from '../../components/ui/button';
import type { Client } from '../../services/types';

interface Props {
  clients: Client[];
  /** Presente apenas para ADMIN. */
  actions?: {
    pendingId: number | null;
    onEdit: (client: Client) => void;
    onDeactivate: (client: Client) => void;
    onReactivate: (client: Client) => void;
  };
}

const dash = (v: string | null) => v || '—';

export function ClientsTable({ clients, actions }: Props) {
  return (
    <table className="data-table">
      <caption className="sr-only">Clientes cadastrados</caption>
      <thead>
        <tr>
          <th scope="col">Nome</th>
          <th scope="col">Empresa</th>
          <th scope="col">E-mail</th>
          <th scope="col">Telefone</th>
          <th scope="col">Situação</th>
          {actions && <th scope="col">Ações</th>}
        </tr>
      </thead>
      <tbody>
        {clients.map((c) => (
          <tr key={c.id}>
            <td data-label="Nome" className="font-semibold">
              {c.name}
            </td>
            <td data-label="Empresa">{dash(c.company)}</td>
            <td data-label="E-mail" className="break-any">{dash(c.email)}</td>
            <td data-label="Telefone">{dash(c.phone)}</td>
            <td data-label="Situação">
              <ActiveBadge active={c.active} />
            </td>
            {actions && (
              <td data-label="Ações">
                <div className="flex flex-wrap justify-end gap-2 lg:justify-start">
                  <Button size="sm" variant="secondary" disabled={actions.pendingId !== null} onClick={() => actions.onEdit(c)}>
                    Editar<span className="sr-only"> {c.name}</span>
                  </Button>
                  {c.active ? (
                    <Button size="sm" variant="secondary" disabled={actions.pendingId !== null} onClick={() => actions.onDeactivate(c)}>
                      Desativar<span className="sr-only"> {c.name}</span>
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" disabled={actions.pendingId !== null} onClick={() => actions.onReactivate(c)}>
                      {actions.pendingId === c.id ? 'Reativando…' : 'Reativar'}
                      <span className="sr-only"> {c.name}</span>
                    </Button>
                  )}
                </div>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
