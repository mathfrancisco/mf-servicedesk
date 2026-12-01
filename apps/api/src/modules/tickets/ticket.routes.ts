import { Router } from 'express';
import { idSchema, paginated, parse } from '../../shared/http.js';
import { getAuthenticatedUser, type createAuthMiddleware } from '../auth/auth.middleware.js';
import { changeStatusSchema, createTicketSchema, listTicketsSchema, updateTicketSchema } from './ticket.schema.js';
import type { TicketService } from './ticket.service.js';

export function createTicketRoutes(service: TicketService, { authenticate }: ReturnType<typeof createAuthMiddleware>) {
  const routes = Router();
  routes.use(authenticate);

  routes.get('/', async (request, response) => {
    const query = parse(listTicketsSchema, request.query);
    const { items, total } = await service.list(query);
    response.json(paginated(items, total, query));
  });

  routes.get('/:id', async (request, response) => {
    response.json({ data: await service.get(parse(idSchema, request.params.id)) });
  });

  routes.post('/', async (request, response) => {
    const input = parse(createTicketSchema, request.body);
    response.status(201).json({ data: await service.create(input, getAuthenticatedUser(response)!.id) });
  });

  routes.patch('/:id', async (request, response) => {
    const id = parse(idSchema, request.params.id);
    response.json({ data: await service.update(id, parse(updateTicketSchema, request.body)) });
  });

  routes.patch('/:id/status', async (request, response) => {
    const id = parse(idSchema, request.params.id);
    response.json({ data: await service.changeStatus(id, parse(changeStatusSchema, request.body).status) });
  });

  return routes;
}
