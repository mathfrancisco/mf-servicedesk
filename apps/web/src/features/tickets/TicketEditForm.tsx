import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Field } from '../../components/Field';
import { ErrorMessage, Notice } from '../../components/feedback';
import { Button } from '../../components/ui/button';
import { Card, CardTitle } from '../../components/ui/card';
import { Input, Select, Textarea } from '../../components/ui/input';
import { PRIORITIES, PRIORITY_LABEL } from '../../lib/format';
import { useAction } from '../../lib/hooks';
import { focusFirstInvalid, validateTicketText, type Errors } from '../../lib/validation';
import { updateTicket } from '../../services/api-services';
import type { Priority, Ticket } from '../../services/types';

interface Values {
  title: string;
  description: string;
  priority: Priority;
}

const from = (t: Ticket): Values => ({ title: t.title, description: t.description, priority: t.priority });
const same = (a: Values, b: Values) => a.title === b.title && a.description === b.description && a.priority === b.priority;

/**
 * Quando o chamado é recarregado (ex.: após um 409), o formulário só é sobrescrito
 * se o usuário não tiver alterações pendentes; caso contrário o que foi digitado é mantido.
 */
export function TicketEditForm({ ticket, onSaved }: { ticket: Ticket; onSaved: () => void }) {
  const [values, setValues] = useState<Values>(from(ticket));
  const [base, setBase] = useState<Values>(from(ticket));
  const [outdated, setOutdated] = useState(false);
  const [errors, setErrors] = useState<Errors<keyof Values>>({});
  const action = useAction();
  const form = useRef<HTMLFormElement>(null);
  const dirty = !same(values, base);

  useEffect(() => {
    const next = from(ticket);
    if (same(next, base)) return;
    setBase(next);
    if (same(values, next)) {
      setOutdated(false); // o recarregamento só confirmou o que já está no formulário (ex.: após salvar)
    } else if (same(values, base)) {
      setValues(next);
      setOutdated(false);
    } else {
      setOutdated(true);
    }
  }, [ticket]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateTicketText(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return focusFirstInvalid(form.current);
    const body = { title: values.title.trim(), description: values.description.trim(), priority: values.priority };
    const result = await action.run(() => updateTicket(ticket.id, body));
    if (result.ok) {
      setValues(body);
      setOutdated(false);
      onSaved();
    }
  };

  return (
    <Card aria-labelledby="edit-title">
      <CardTitle id="edit-title" className="mb-4">
        Editar chamado
      </CardTitle>
      <form ref={form} onSubmit={submit} noValidate className="grid gap-4">
        {outdated && (
          <Notice>Este chamado foi atualizado por outra ação. Suas alterações ainda não salvas foram mantidas.</Notice>
        )}
        <ErrorMessage error={action.error} />
        <Field id="edit-title-input" label="Título" hint="De 5 a 150 caracteres." error={errors.title}>
          {(p) => <Input {...p} autoComplete="off" value={values.title} onChange={(e) => setValues({ ...values, title: e.target.value })} />}
        </Field>
        <Field id="edit-description" label="Descrição" hint="De 10 a 3000 caracteres." error={errors.description}>
          {(p) => <Textarea {...p} value={values.description} onChange={(e) => setValues({ ...values, description: e.target.value })} />}
        </Field>
        <div className="sm:max-w-xs">
          <Field id="edit-priority" label="Prioridade">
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
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={action.pending || !dirty}>
            {action.pending ? 'Salvando…' : 'Salvar alterações'}
          </Button>
          {!dirty && <p className="text-sm text-muted">Nenhuma alteração para salvar.</p>}
        </div>
      </form>
    </Card>
  );
}
