import { Router } from 'express';
import type { DatabaseHealth } from '../../config/database.js';

export function createHealthRoutes(database: DatabaseHealth) {
  const healthRoutes = Router();

  healthRoutes.get('/health', (_request, response) => {
    response.json({ status: 'ok', service: 'mf-servicedesk', version: '1.0.0' });
  });

  healthRoutes.get('/ready', async (_request, response) => {
    if (await database.isAvailable()) {
      response.json({ status: 'ready', database: 'connected' });
      return;
    }

    response.status(503).json({ status: 'not_ready', database: 'unavailable' });
  });

  return healthRoutes;
}
