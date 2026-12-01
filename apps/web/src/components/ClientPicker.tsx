import { useState } from 'react';
import { describeError } from '../lib/errors';
import { useDebouncedValue, useResource } from '../lib/hooks';
import { getClient, getClients } from '../services/api-services';
import type { Client } from '../services/types';
import { Field } from './Field';
import { Button } from './ui/button';
import { Input, Select } from './ui/input';

const LIMIT = 100;

interface Props {
  id: string;
  label: string;
  emptyLabel: string;
  value: number | null;
  onChange: (id: number | null) => void;
  /** true: só clientes ativos (novo chamado). false: todos, inclusive inativos (filtro). */
  activeOnly: boolean;
  error?: string;
  optional?: boolean;
}

/**
 * Seleção de cliente com busca no servidor por nome. Nunca corta a lista em silêncio:
 * quando há mais resultados do que o exibido, avisa e pede para refinar a busca.
 */
export function ClientPicker({ id, label, emptyLabel, value, onChange, activeOnly, error, optional }: Props) {
  const [text, setText] = useState('');
  const search = useDebouncedValue(text.trim(), 300);
  const list = useResource(`picker:${activeOnly}:${search}`, (signal) =>
    getClients({ page: 1, limit: LIMIT, search: search || undefined, active: activeOnly ? 'true' : undefined }, signal),
  );

  const results = list.data?.data ?? [];
  const known = results.find((c) => c.id === value);
  const [chosen, setChosen] = useState<Client | null>(null);
  const needsLookup = value !== null && !known && chosen?.id !== value;
  const lookup = useResource(`picker-one:${needsLookup ? value : 'none'}`, (signal) =>
    needsLookup && value !== null ? getClient(value, signal) : Promise.resolve(null),
  );

  const extra = known ? null : chosen?.id === value ? chosen : (lookup.data ?? null);
  const options = extra && extra.id === value ? [extra, ...results] : results;
  const total = list.data?.pagination.total ?? 0;
  const searching = list.loading || text.trim() !== search;

  let status: string | undefined;
  if (list.error) status = undefined;
  else if (searching) status = 'Buscando clientes…';
  else if (total === 0) {
    status = search
      ? 'Nenhum cliente encontrado para essa busca.'
      : activeOnly
        ? 'Não há clientes ativos. Cadastre ou reative um cliente para abrir chamados.'
        : 'Nenhum cliente cadastrado.';
  } else if (total > results.length) {
    status = `Exibindo ${results.length} de ${total} clientes. Refine a busca pelo nome para ver os demais.`;
  } else {
    status = `${total} ${total === 1 ? 'cliente encontrado' : 'clientes encontrados'}.`;
  }

  return (
    <div className="grid content-start gap-2">
      <Field id={`${id}-busca`} label="Buscar cliente por nome" hint={undefined}>
        {(p) => (
          <Input {...p} type="search" maxLength={120} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
        )}
      </Field>
      <Field id={id} label={label} optional={optional} error={error}>
        {(p) => (
          <Select
            {...p}
            value={value === null ? '' : String(value)}
            onChange={(e) => {
              const next = e.target.value ? Number(e.target.value) : null;
              setChosen(options.find((c) => c.id === next) ?? null);
              onChange(next);
            }}
          >
            <option value="">{emptyLabel}</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.company ? ` (${c.company})` : ''}
                {c.active ? '' : ' — inativo'}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div aria-live="polite" className="text-xs text-muted">
        {status}
        {list.error ? (
          <span className="flex flex-wrap items-center gap-2 text-danger-ink">
            {describeError(list.error)}
            <Button size="sm" variant="secondary" onClick={list.reload}>
              Tentar novamente
            </Button>
          </span>
        ) : null}
      </div>
    </div>
  );
}
