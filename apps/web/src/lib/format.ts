import type { Priority, Role, TicketStatus } from '../services/types';

export const TICKET_STATUSES: readonly TicketStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];
export const PRIORITIES: readonly Priority[] = ['LOW', 'MEDIUM', 'HIGH'];

export const STATUS_LABEL: Record<TicketStatus, string> = {
  OPEN: 'Aberto',
  IN_PROGRESS: 'Em andamento',
  RESOLVED: 'Resolvido',
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  LOW: 'Baixa',
  MEDIUM: 'Média',
  HIGH: 'Alta',
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Administrador',
  SUPPORT: 'Atendente',
};

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const time = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'medium' });

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : dateTime.format(date);
}

export const formatTime = (date: Date) => time.format(date);

export const formatNumber = (value: number, maxFractionDigits = 1) =>
  value.toLocaleString('pt-BR', { maximumFractionDigits: maxFractionDigits });

/** Apenas caminhos internos; evita redirecionamento aberto. */
export function safeRedirect(path: unknown, fallback = '/dashboard'): string {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return fallback;
  if (path.includes('\\') || path.startsWith('/login')) return fallback;
  return path;
}
