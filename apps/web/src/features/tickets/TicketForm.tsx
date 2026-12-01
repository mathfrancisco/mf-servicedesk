import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ClientPicker } from '../../components/ClientPicker';
import { Field } from '../../components/Field';
import { ErrorMessage } from '../../components/feedback';
import { Button } from '../../components/ui/button';
import { Card, CardTitle } from '../../components/ui/card';
import { Input, Select, Textarea } from '../../components/ui/input';
import { PRIORITIES, PRIORITY_LABEL } from '../../lib/format';
import { useAction } from '../../lib/hooks';
import { focusFirstInvalid, validateTicket, type Errors, type TicketValues } from '../../lib/validation';
import { createTicket } from '../../services/api-services';
import type { Priority, Ticket } from '../../services/types';

export function TicketForm({ onCreated, onCancel }: { onCreated: (ticket: Ticket) => void; onCancel: () => void }) {
  const [values, setValues] = useState<TicketValues>({ title: '', description: '', clientId: null, priority: 'MEDIUM' });
  const [errors, setErrors] = useState<Errors<keyof TicketValues>>({});
  const action = useAction();
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateTicket(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return focusFirstInvalid(form.current);
    const { clientId } = values;
    if (clientId === null) return;
    const result = await action.run(() =>
      createTicket({
        title: values.title.trim(),
        description: values.description.trim(),
        clientId,
        priority: values.priority,
      }),
    );
    if (result.ok) onCreated(result.value);
  };

  return (
    <Card aria-labelledby="ticket-form-title">
      <CardTitle id="ticket-form-title" ref={heading} tabIndex={-1} className="mb-4 focus:outline-none">
        Novo chamado
      </CardTitle>
      <form ref={form} onSubmit={submit} noValidate className="grid gap-4">
        <ErrorMessage error={action.error} />
        <Field id="ticket-title" label="Título" hint="De 5 a 150 caracteres." error={errors.title}>
          {(p) => <Input {...p} autoComplete="off" value={values.title} onChange={(e) => setValues({ ...values, title: e.target.value })} />}
        </Field>
        <Field id="ticket-description" label="Descrição" hint="De 10 a 3000 caracteres." error={errors.description}>
          {(p) => <Textarea {...p} value={values.description} onChange={(e) => setValues({ ...values, description: e.target.value })} />}
        </Field>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <ClientPicker
            id="ticket-client"
            label="Cliente"
            emptyLabel="Selecione um cliente"
            activeOnly
            value={values.clientId}
            onChange={(clientId) => setValues((v) => ({ ...v, clientId }))}
            error={errors.clientId}
          />
          <div className="content-start">
            <Field id="ticket-priority" label="Prioridade">
              {(p) => (
                <Select {...p} value={values.priority} onChange={(e) => setValues({ ...values, priority: e.target.value as Priority })}>
                  {PRIORITIES.map((value) => (
                    <option key={value} value={value}>
                      {PRIORITY_LABEL[value]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={action.pending}>
            {action.pending ? 'Criando…' : 'Criar chamado'}
          </Button>
          <Button variant="secondary" onClick={onCancel} disabled={action.pending}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}
