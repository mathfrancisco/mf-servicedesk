export const ticketStatuses = ['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const;
export const ticketPriorities = ['LOW', 'MEDIUM', 'HIGH'] as const;

export type TicketStatus = (typeof ticketStatuses)[number];
export type TicketPriority = (typeof ticketPriorities)[number];

export type TicketRecord = {
  id: number;
  title: string;
  description: string;
  clientId: number;
  createdById: number;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
  client: { id: number; name: string };
  author: { id: number; name: string };
};

export type TicketCreate = { title: string; description: string; clientId: number; priority: TicketPriority; createdById: number };
export type TicketCreateResult = { ticket: TicketRecord } | { rejected: 'CLIENT_NOT_FOUND' | 'CLIENT_INACTIVE' };
export type TicketUpdate = Partial<Pick<TicketCreate, 'title' | 'description' | 'priority'>>;
export type TicketListQuery = {
  page: number;
  limit: number;
  status?: TicketStatus | undefined;
  priority?: TicketPriority | undefined;
  clientId?: number | undefined;
  search?: { text: string; id?: number | undefined } | undefined;
};

export type TicketRepository = {
  list(query: TicketListQuery): Promise<{ items: TicketRecord[]; total: number }>;
  findById(id: number): Promise<TicketRecord | null>;
  /** Must check the client (exists, active) and insert atomically, safe against concurrent client inactivation. */
  create(data: TicketCreate): Promise<TicketCreateResult>;
  update(id: number, data: TicketUpdate): Promise<TicketRecord>;
  /** Sets status and resolvedAt together only if the ticket is still in `from`; returns null otherwise. */
  transition(id: number, from: TicketStatus, to: TicketStatus, resolvedAt: Date | null): Promise<TicketRecord | null>;
};
