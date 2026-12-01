import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Field } from '../../components/Field';
import { ErrorMessage } from '../../components/feedback';
import { Button } from '../../components/ui/button';
import { Card, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { useAction } from '../../lib/hooks';
import { focusFirstInvalid, validateClient, type ClientValues, type Errors } from '../../lib/validation';
import { createClient, updateClient } from '../../services/api-services';
import type { Client } from '../../services/types';

interface Props {
  /** Cliente em edição; ausente = novo cliente. */
  client?: Client;
  onSaved: (client: Client) => void;
  onCancel: () => void;
}

export function ClientForm({ client, onSaved, onCancel }: Props) {
  const [values, setValues] = useState<ClientValues>({
    name: client?.name ?? '',
    company: client?.company ?? '',
    email: client?.email ?? '',
    phone: client?.phone ?? '',
  });
  const [errors, setErrors] = useState<Errors<keyof ClientValues>>({});
  const action = useAction();
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const set = (key: keyof ClientValues) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateClient(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return focusFirstInvalid(form.current);

    const text = (v: string) => v.trim();
    const result = await action.run(() =>
      client
        ? updateClient(client.id, {
            name: text(values.name),
            company: text(values.company) || null,
            email: text(values.email) || null,
            phone: text(values.phone) || null,
          })
        : createClient({
            name: text(values.name),
            ...(text(values.company) && { company: text(values.company) }),
            ...(text(values.email) && { email: text(values.email) }),
            ...(text(values.phone) && { phone: text(values.phone) }),
          }),
    );
    if (result.ok) onSaved(result.value);
  };

  return (
    <Card aria-labelledby="client-form-title">
      <CardTitle id="client-form-title" ref={heading} tabIndex={-1} className="mb-4 focus:outline-none">
        {client ? `Editar cliente: ${client.name}` : 'Novo cliente'}
      </CardTitle>
      <form ref={form} onSubmit={submit} noValidate className="grid gap-4">
        <ErrorMessage error={action.error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="client-name" label="Nome" hint="De 3 a 120 caracteres." error={errors.name}>
            {(p) => <Input {...p} autoComplete="off" value={values.name} onChange={set('name')} />}
          </Field>
          <Field id="client-company" label="Empresa" optional error={errors.company}>
            {(p) => <Input {...p} autoComplete="off" value={values.company} onChange={set('company')} />}
          </Field>
          <Field id="client-email" label="E-mail" optional error={errors.email}>
            {(p) => <Input {...p} type="email" autoComplete="off" value={values.email} onChange={set('email')} />}
          </Field>
          <Field id="client-phone" label="Telefone" optional error={errors.phone}>
            {(p) => <Input {...p} type="tel" autoComplete="off" value={values.phone} onChange={set('phone')} />}
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={action.pending}>
            {action.pending ? 'Salvando…' : client ? 'Salvar alterações' : 'Cadastrar cliente'}
          </Button>
          <Button variant="secondary" onClick={onCancel} disabled={action.pending}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}
