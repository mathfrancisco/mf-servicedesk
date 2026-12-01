import { PRIORITY_LABEL, STATUS_LABEL } from '../lib/format';
import type { Priority, TicketStatus } from '../services/types';
import { Badge } from './ui/badge';

const statusStyle = {
  OPEN: { tone: 'info', glyph: '○' },
  IN_PROGRESS: { tone: 'warning', glyph: '◐' },
  RESOLVED: { tone: 'success', glyph: '✓' },
} as const;

const priorityStyle = {
  HIGH: { tone: 'danger', glyph: '▲' },
  MEDIUM: { tone: 'warning', glyph: '■' },
  LOW: { tone: 'neutral', glyph: '▼' },
} as const;

export const StatusBadge = ({ status }: { status: TicketStatus }) => (
  <Badge {...statusStyle[status]}>{STATUS_LABEL[status]}</Badge>
);

export const PriorityBadge = ({ priority }: { priority: Priority }) => (
  <Badge {...priorityStyle[priority]}>{PRIORITY_LABEL[priority]}</Badge>
);

export const ActiveBadge = ({ active }: { active: boolean }) => (
  <Badge tone={active ? 'success' : 'neutral'} glyph={active ? '●' : '○'}>
    {active ? 'Ativo' : 'Inativo'}
  </Badge>
);
