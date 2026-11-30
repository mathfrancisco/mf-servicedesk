import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import express from 'express';
import type { DatabaseHealth } from './config/database.js';
import { createHealthRoutes } from './modules/health/health.routes.js';

const unavailableDatabase: DatabaseHealth = {
  isAvailable: async () => false,
  close: async () => {},
};

export function createApp({
  webDirectory = fileURLToPath(new URL('../../web/dist/', import.meta.url)),
  database = unavailableDatabase,
} = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use('/api', createHealthRoutes(database));
  app.use('/api', (_request, response) => {
    response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Rota não encontrada.' } });
  });

  app.use(express.static(webDirectory));
  app.get('/{*path}', (request, response, next) => {
    if (!request.accepts('html')) {
      next();
      return;
    }

    response.sendFile(join(webDirectory, 'index.html'), (error) => {
      if (error) next(error);
    });
  });

  return app;
}
