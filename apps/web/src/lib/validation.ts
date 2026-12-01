import type { Priority } from '../services/types';

export type Errors<K extends string> = Partial<Record<K, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function range(value: string, min: number, max: number, label: string): string | undefined {
  const length = value.trim().length;
  if (length === 0) return `Informe ${label}.`;
  if (length < min) return `Use pelo menos ${min} caracteres.`;
  if (length > max) return `Use no máximo ${max} caracteres.`;
  return undefined;
}

function compact<K extends string>(errors: Errors<K>): Errors<K> {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as Errors<K>;
}

export interface LoginValues {
  email: string;
  password: string;
}
export function validateLogin(v: LoginValues) {
  return compact<keyof LoginValues>({
    email: !v.email.trim()
      ? 'Informe o e-mail.'
      : !EMAIL.test(v.email.trim())
        ? 'Informe um e-mail válido.'
        : undefined,
    password: v.password ? undefined : 'Informe a senha.',
  });
}

export interface ClientValues {
  name: string;
  company: string;
  email: string;
  phone: string;
}
export function validateClient(v: ClientValues) {
  const email = v.email.trim();
  return compact<keyof ClientValues>({
    name: range(v.name, 3, 120, 'o nome'),
    company: v.company.trim().length > 150 ? 'Use no máximo 150 caracteres.' : undefined,
    email: !email
      ? undefined
      : !EMAIL.test(email)
        ? 'Informe um e-mail válido.'
        : email.length > 254
          ? 'Use no máximo 254 caracteres.'
          : undefined,
    phone: v.phone.trim().length > 20 ? 'Use no máximo 20 caracteres.' : undefined,
  });
}

export interface TicketValues {
  title: string;
  description: string;
  clientId: number | null;
  priority: Priority;
}
export function validateTicketText(v: Pick<TicketValues, 'title' | 'description'>) {
  return compact<'title' | 'description'>({
    title: range(v.title, 5, 150, 'o título'),
    description: range(v.description, 10, 3000, 'a descrição'),
  });
}
export function validateTicket(v: TicketValues) {
  return compact<keyof TicketValues>({
    ...validateTicketText(v),
    clientId: v.clientId === null ? 'Selecione um cliente.' : undefined,
  });
}

export function focusFirstInvalid(form: HTMLFormElement | null) {
  requestAnimationFrame(() =>
    form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
  );
}
