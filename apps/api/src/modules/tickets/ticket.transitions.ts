import type { TicketStatus } from './ticket.types.js';

const allowed: Record<TicketStatus, readonly TicketStatus[]> = {
  OPEN: ['IN_PROGRESS'],
  IN_PROGRESS: ['OPEN', 'RESOLVED'],
  RESOLVED: ['OPEN'],
};

export function canTransition(from: TicketStatus, to: TicketStatus) {
  return allowed[from].includes(to);
}
