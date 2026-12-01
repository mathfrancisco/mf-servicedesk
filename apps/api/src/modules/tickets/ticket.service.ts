import type { z } from 'zod';
import { clientInactive, clientNotFound, invalidStatusTransition, statusConflict, ticketNotFound } from '../../shared/errors.js';
import { maxInt32 } from '../../shared/http.js';
import type { createTicketSchema, listTicketsSchema, updateTicketSchema } from './ticket.schema.js';
import { canTransition } from './ticket.transitions.js';
import type { TicketRecord, TicketRepository, TicketStatus } from './ticket.types.js';

export function toTicket(ticket: TicketRecord) {
  return {
    id: ticket.id,
    title: ticket.title,
    description: ticket.description,
    clientId: ticket.clientId,
    createdBy: ticket.createdById,
    priority: ticket.priority,
    status: ticket.status,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    resolvedAt: ticket.resolvedAt,
    client: { id: ticket.client.id, name: ticket.client.name },
    author: { id: ticket.author.id, name: ticket.author.name },
  };
}

export function createTicketService(repository: TicketRepository, now: () => Date = () => new Date()) {
  async function get(id: number) {
    const ticket = await repository.findById(id);
    if (!ticket) throw ticketNotFound();
    return ticket;
  }

  return {
    async list({ search, ...query }: z.output<typeof listTicketsSchema>) {
      const numericId = search && /^\d+$/.test(search) && Number(search) <= maxInt32 ? Number(search) : undefined;
      const { items, total } = await repository.list({ ...query, search: search ? { text: search, id: numericId } : undefined });
      return { items: items.map(toTicket), total };
    },
    async get(id: number) {
      return toTicket(await get(id));
    },
    async create(input: z.output<typeof createTicketSchema>, createdById: number) {
      const result = await repository.create({ ...input, createdById });
      if ('rejected' in result) throw result.rejected === 'CLIENT_NOT_FOUND' ? clientNotFound() : clientInactive();
      return toTicket(result.ticket);
    },
    async update(id: number, input: z.output<typeof updateTicketSchema>) {
      await get(id);
      return toTicket(await repository.update(id, input));
    },
    async changeStatus(id: number, to: TicketStatus) {
      const ticket = await get(id);
      if (!canTransition(ticket.status, to)) throw invalidStatusTransition();
      const updated = await repository.transition(id, ticket.status, to, to === 'RESOLVED' ? now() : null);
      if (!updated) throw statusConflict();
      return toTicket(updated);
    },
  };
}

export type TicketService = ReturnType<typeof createTicketService>;
