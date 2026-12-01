import { Router } from 'express';
import type { createAuthMiddleware } from '../auth/auth.middleware.js';
import type { DashboardService } from './dashboard.service.js';

export function createDashboardRoutes(service: DashboardService, { authenticate }: ReturnType<typeof createAuthMiddleware>) {
  const routes = Router();
  routes.get('/', authenticate, async (_request, response) => {
    response.json({ data: await service.get() });
  });
  return routes;
}
