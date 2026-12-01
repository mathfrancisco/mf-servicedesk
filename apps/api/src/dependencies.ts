import type { PrismaClient } from '@prisma/client';
import { createPrismaAuthUserRepository } from './modules/auth/auth.repository.js';
import { createPrismaClientRepository } from './modules/clients/client.repository.js';
import { createPrismaDashboardRepository } from './modules/dashboard/dashboard.repository.js';
import { createPrismaTicketRepository } from './modules/tickets/ticket.repository.js';

/** Real repositories for createApp({ ...createPrismaDependencies(prisma), auth }); used by server.ts and integration tests. */
export function createPrismaDependencies(prisma: PrismaClient) {
  return {
    users: createPrismaAuthUserRepository(prisma),
    clients: createPrismaClientRepository(prisma),
    tickets: createPrismaTicketRepository(prisma),
    dashboard: createPrismaDashboardRepository(prisma),
  };
}
