import { z } from 'zod';
import { maxInt32, idSchema, paginationShape, searchText } from '../../shared/http.js';
import { ticketPriorities, ticketStatuses } from './ticket.types.js';

const title = z.string().trim().min(5).max(150);
const description = z.string().trim().min(10).max(3000);
const priority = z.enum(ticketPriorities);

export const createTicketSchema = z.strictObject({
  title,
  description,
  clientId: z.number().int().min(1).max(maxInt32),
  priority: priority.default('MEDIUM'),
});

export const updateTicketSchema = z.strictObject({
  title: title.optional(),
  description: description.optional(),
  priority: priority.optional(),
}).refine((value) => Object.keys(value).length > 0);

export const changeStatusSchema = z.strictObject({ status: z.enum(ticketStatuses) });

export const listTicketsSchema = z.strictObject({
  ...paginationShape,
  status: z.enum(ticketStatuses).optional(),
  priority: priority.optional(),
  clientId: idSchema.optional(),
  search: searchText(150).optional(),
});
