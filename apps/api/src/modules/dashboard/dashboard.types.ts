import type { TicketPriority, TicketStatus } from '../tickets/ticket.types.js';

export type DashboardStats = {
  total: number;
  byStatus: Record<TicketStatus, number>;
  byPriority: Record<TicketPriority, number>;
  /** Unrounded mean of resolvedAt - createdAt over RESOLVED tickets, in hours; null when none. */
  averageResolutionHours: number | null;
};

export type DashboardRepository = {
  /** Must read every number from one consistent snapshot of the whole tickets table. */
  getStats(): Promise<DashboardStats>;
};
