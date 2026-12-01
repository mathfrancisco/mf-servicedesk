import { useEffect, useRef, useState } from 'react';
import { Field } from './Field';
import { Input } from './ui/input';

interface Props {
  id: string;
  label: string;
  /** Valor atual na URL. */
  value: string;
  onCommit: (value: string) => void;
  hint?: string;
}

/** Campo de busca com debounce; sincroniza com a URL sem apagar o que está sendo digitado. */
export function SearchInput({ id, label, value, onCommit, hint }: Props) {
  const [text, setText] = useState(value);
  const pushed = useRef(value);
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  });

  useEffect(() => {
    if (value !== pushed.current) {
      pushed.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = text.trim();
      if (next !== pushed.current) {
        pushed.current = next;
        commit.current(next);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <Field id={id} label={label} hint={hint}>
      {(p) => <Input {...p} type="search" maxLength={120} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />}
    </Field>
  );
}
