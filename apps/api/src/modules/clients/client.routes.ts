import { Router } from 'express';
import { idSchema, paginated, parse } from '../../shared/http.js';
import type { createAuthMiddleware } from '../auth/auth.middleware.js';
import { createClientSchema, listClientsSchema, updateClientSchema } from './client.schema.js';
import type { ClientService } from './client.service.js';

export function createClientRoutes(service: ClientService, { authenticate, requireRole }: ReturnType<typeof createAuthMiddleware>) {
  const routes = Router();
  routes.use(authenticate);

  routes.get('/', async (request, response) => {
    const query = parse(listClientsSchema, request.query);
    const { items, total } = await service.list(query);
    response.json(paginated(items, total, query));
  });

  routes.get('/:id', async (request, response) => {
    response.json({ data: await service.get(parse(idSchema, request.params.id)) });
  });

  routes.post('/', requireRole('ADMIN'), async (request, response) => {
    response.status(201).json({ data: await service.create(parse(createClientSchema, request.body)) });
  });

  routes.patch('/:id', requireRole('ADMIN'), async (request, response) => {
    const id = parse(idSchema, request.params.id);
    response.json({ data: await service.update(id, parse(updateClientSchema, request.body)) });
  });

  return routes;
}
