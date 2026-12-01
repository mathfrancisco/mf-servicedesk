import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorMessage } from '../../components/feedback';
import { Button } from '../../components/ui/button';
import { Card, CardTitle } from '../../components/ui/card';
import { STATUS_LABEL } from '../../lib/format';
import { isStatus } from '../../lib/errors';
import { useAction } from '../../lib/hooks';
import { updateTicketStatus } from '../../services/api-services';
import type { Ticket, TicketStatus } from '../../services/types';

interface Transition {
  to: TicketStatus;
  label: string;
  variant: 'primary' | 'secondary';
  confirm?: boolean;
}

/** Espelha a máquina de estados da SPEC-03; o servidor continua sendo a autoridade. */
const TRANSITIONS: Record<TicketStatus, Transition[]> = {
  OPEN: [{ to: 'IN_PROGRESS', label: 'Iniciar atendimento', variant: 'primary' }],
  IN_PROGRESS: [
    { to: 'OPEN', label: 'Voltar para aberto', variant: 'secondary' },
    { to: 'RESOLVED', label: 'Resolver', variant: 'primary' },
  ],
  RESOLVED: [{ to: 'OPEN', label: 'Reabrir', variant: 'secondary', confirm: true }],
};

interface Props {
  ticket: Ticket;
  /** true enquanto o chamado é recarregado; evita agir sobre um estado possivelmente velho. */
  disabled: boolean;
  onChanged: (status: TicketStatus) => void;
  /** Conflito 409: o chamador deve recarregar o chamado. */
  onConflict: () => void;
}

export function StatusActions({ ticket, disabled, onChanged, onConflict }: Props) {
  const action = useAction();
  const [reopening, setReopening] = useState(false);

  const change = async (to: TicketStatus) => {
    const result = await action.run(() => updateTicketStatus(ticket.id, to));
    if (result.ok) {
      setReopening(false);
      onChanged(to);
    } else if (isStatus(result.error, 409)) {
      // Estado mudou no servidor: mostra a mensagem e recarrega o chamado.
      setReopening(false);
      onConflict();
    }
  };

  return (
    <Card aria-labelledby="status-actions">
      <CardTitle id="status-actions" className="mb-1">
        Ações de status
      </CardTitle>
      <p className="mb-4 text-sm text-muted">Status atual: {STATUS_LABEL[ticket.status]}.</p>
      {!reopening && <ErrorMessage error={action.error} className="mb-4" />}
      <div className="flex flex-wrap gap-2">
        {TRANSITIONS[ticket.status].map((t) => (
          <Button
            key={t.label}
            variant={t.variant}
            disabled={action.pending || disabled}
            onClick={() => (t.confirm ? setReopening(true) : void change(t.to))}
          >
            {t.label}
          </Button>
        ))}
      </div>
      <ConfirmDialog
        open={reopening}
        onOpenChange={setReopening}
        title="Reabrir chamado?"
        description="O chamado voltará para o status Aberto e a data de resolução será removida."
        confirmLabel="Reabrir"
        pending={action.pending}
        error={action.error}
        onConfirm={() => void change('OPEN')}
      />
    </Card>
  );
}
