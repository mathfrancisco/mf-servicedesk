import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import type { DatabaseHealth } from './config/database.js';
import { createErrorHandler, notFound, requestId, requestLogger, requireAllowedOrigin, securityHeaders } from './middleware/http-security.js';
import { createAuthMiddleware } from './modules/auth/auth.middleware.js';
import { createAuthRoutes } from './modules/auth/auth.routes.js';
import type { AuthConfig, AuthUserRepository } from './modules/auth/auth.types.js';
import { createClientRoutes } from './modules/clients/client.routes.js';
import { createClientService } from './modules/clients/client.service.js';
import type { ClientRepository } from './modules/clients/client.types.js';
import { createDashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { createDashboardService } from './modules/dashboard/dashboard.service.js';
import type { DashboardRepository } from './modules/dashboard/dashboard.types.js';
import { createHealthRoutes } from './modules/health/health.routes.js';
import { createTicketRoutes } from './modules/tickets/ticket.routes.js';
import { createTicketService } from './modules/tickets/ticket.service.js';
import type { TicketRepository } from './modules/tickets/ticket.types.js';
import { silentLogger, type Logger } from './shared/logger.js';

const unavailableDatabase: DatabaseHealth = {
  isAvailable: async () => false,
  close: async () => {},
};

export function createApp({
  webDirectory = fileURLToPath(new URL('../../web/dist/', import.meta.url)),
  database = unavailableDatabase,
  users,
  auth,
  clients,
  tickets,
  dashboard,
  logger = silentLogger,
  now,
}: {
  webDirectory?: string;
  database?: DatabaseHealth;
  users?: AuthUserRepository;
  auth?: AuthConfig;
  clients?: ClientRepository;
  tickets?: TicketRepository;
  dashboard?: DashboardRepository;
  logger?: Logger;
  now?: () => Date;
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Nginx runs on the same host: trust only loopback/private hops so req.ip (rate limit) is the real client.
  app.set('trust proxy', ['loopback', 'uniquelocal']);
  app.use(requestId());
  app.use(requestLogger(logger));
  app.use(securityHeaders);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(requireAllowedOrigin(auth?.appOrigin));

  app.use('/api', createHealthRoutes(database));
  if (users && auth) {
    app.use('/api/auth', createAuthRoutes(users, auth));
    const authMiddleware = createAuthMiddleware(users, auth);
    if (clients) app.use('/api/clients', createClientRoutes(createClientService(clients), authMiddleware));
    if (tickets) app.use('/api/tickets', createTicketRoutes(createTicketService(tickets, now), authMiddleware));
    if (dashboard) app.use('/api/dashboard', createDashboardRoutes(createDashboardService(dashboard), authMiddleware));
  }
  app.use('/api', notFound);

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

  app.use(notFound);
  app.use(createErrorHandler(logger));
  return app;
}
