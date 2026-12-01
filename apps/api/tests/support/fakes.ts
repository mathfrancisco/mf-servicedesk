import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { sessionCookieName } from '../../src/modules/auth/auth.middleware.js';
import type { AuthConfig, AuthUser } from '../../src/modules/auth/auth.types.js';
import type { ClientRecord, ClientRepository } from '../../src/modules/clients/client.types.js';
import type { DashboardRepository } from '../../src/modules/dashboard/dashboard.types.js';
import type { TicketRecord, TicketRepository } from '../../src/modules/tickets/ticket.types.js';
import type { Logger } from '../../src/shared/logger.js';

export const authConfig: AuthConfig = {
  jwtSecret: 'test-secret-that-is-long-enough-for-jwt-signing',
  appOrigin: 'http://localhost:3000',
};

export const admin: AuthUser = { id: 1, name: 'Admin Demo', email: 'admin@example.com', passwordHash: 'unused', role: 'ADMIN', active: true };
export const support: AuthUser = { id: 2, name: 'Suporte Demo', email: 'support@example.com', passwordHash: 'unused', role: 'SUPPORT', active: true };

export function cookieFor(userId: number) {
  return `${sessionCookieName}=${jwt.sign({ sub: String(userId) }, authConfig.jwtSecret, { algorithm: 'HS256' })}`;
}

/** In-memory repositories. They mirror the repository contracts only: they do not prove any SQL. */
export function createFakes() {
  const users = [admin, support];
  const clients: ClientRecord[] = [];
  const tickets: TicketRecord[] = [];
  let tick = 0;
  const nextDate = () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++));
  const state = {
    failWith: undefined as Error | undefined,
    /** Runs inside transition() before the conditional check, to simulate another request winning the race. */
    beforeTransition: undefined as ((ticket: TicketRecord) => void) | undefined,
  };
  const guard = () => {
    if (state.failWith) throw state.failWith;
  };
  const page = <T>(items: T[], query: { page: number; limit: number }) => ({
    items: items.slice((query.page - 1) * query.limit, query.page * query.limit),
    total: items.length,
  });

  const clientRepository: ClientRepository = {
    async list(query) {
      guard();
      const found = clients
        .filter((client) => !query.search || client.name.toLowerCase().includes(query.search.toLowerCase()))
        .filter((client) => query.active === undefined || client.active === query.active)
        .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
      return page(found, query);
    },
    async findById(id) {
      guard();
      return clients.find((client) => client.id === id) ?? null;
    },
    async create(data) {
      guard();
      const now = nextDate();
      const client = { id: clients.length + 1, ...data, active: true, createdAt: now, updatedAt: now };
      clients.push(client);
      return client;
    },
    async update(id, data) {
      guard();
      const client = clients.find((candidate) => candidate.id === id)!;
      Object.assign(client, data, { updatedAt: nextDate() });
      return client;
    },
  };

  const ticketRepository: TicketRepository = {
    async list(query) {
      guard();
      const found = tickets
        .filter((ticket) => !query.status || ticket.status === query.status)
        .filter((ticket) => !query.priority || ticket.priority === query.priority)
        .filter((ticket) => !query.clientId || ticket.clientId === query.clientId)
        .filter((ticket) => !query.search || ticket.title.toLowerCase().includes(query.search.text.toLowerCase()) || ticket.id === query.search.id)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id);
      return page(found, query);
    },
    async findById(id) {
      guard();
      return tickets.find((ticket) => ticket.id === id) ?? null;
    },
    async create({ createdById, ...data }) {
      guard();
      const client = clients.find((candidate) => candidate.id === data.clientId);
      if (!client) return { rejected: 'CLIENT_NOT_FOUND' };
      if (!client.active) return { rejected: 'CLIENT_INACTIVE' };
      const now = nextDate();
      const ticket: TicketRecord = {
        id: tickets.length + 1,
        ...data,
        createdById,
        status: 'OPEN',
        createdAt: now,
        updatedAt: now,
        resolvedAt: null,
        client: { id: client.id, name: client.name },
        author: { id: createdById, name: users.find((user) => user.id === createdById)!.name },
      };
      tickets.push(ticket);
      return { ticket };
    },
    async update(id, data) {
      guard();
      const ticket = tickets.find((candidate) => candidate.id === id)!;
      Object.assign(ticket, data, { updatedAt: nextDate() });
      return ticket;
    },
    async transition(id, from, to, resolvedAt) {
      guard();
      const ticket = tickets.find((candidate) => candidate.id === id)!;
      state.beforeTransition?.(ticket);
      if (ticket.status !== from) return null;
      Object.assign(ticket, { status: to, resolvedAt, updatedAt: nextDate() });
      return ticket;
    },
  };

  const dashboardRepository: DashboardRepository = {
    async getStats() {
      guard();
      const count = <K extends keyof TicketRecord>(key: K, value: TicketRecord[K]) => tickets.filter((ticket) => ticket[key] === value).length;
      const resolved = tickets.filter((ticket) => ticket.status === 'RESOLVED' && ticket.resolvedAt);
      return {
        total: tickets.length,
        byStatus: { OPEN: count('status', 'OPEN'), IN_PROGRESS: count('status', 'IN_PROGRESS'), RESOLVED: count('status', 'RESOLVED') },
        byPriority: { LOW: count('priority', 'LOW'), MEDIUM: count('priority', 'MEDIUM'), HIGH: count('priority', 'HIGH') },
        averageResolutionHours: resolved.length
          ? resolved.reduce((sum, ticket) => sum + (ticket.resolvedAt!.getTime() - ticket.createdAt.getTime()), 0) / resolved.length / 3_600_000
          : null,
      };
    },
  };

  return {
    users,
    clients,
    tickets,
    state,
    repositories: {
      users: {
        findByEmail: async (email: string) => users.find((user) => user.email === email) ?? null,
        findById: async (id: number) => {
          guard();
          return users.find((user) => user.id === id) ?? null;
        },
      },
      clients: clientRepository,
      tickets: ticketRepository,
      dashboard: dashboardRepository,
    },
  };
}

export type Fakes = ReturnType<typeof createFakes>;

export function createTestApp(options: { logger?: Logger; now?: () => Date } = {}) {
  const fakes = createFakes();
  const app = createApp({ ...fakes.repositories, auth: authConfig, ...options });
  return { app, fakes };
}

export function seedClient(fakes: Fakes, overrides: Partial<ClientRecord> = {}) {
  const now = new Date(Date.UTC(2025, 11, 31));
  const client: ClientRecord = {
    id: fakes.clients.length + 1,
    name: `Cliente ${fakes.clients.length + 1}`,
    company: null,
    email: null,
    phone: null,
    active: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
  fakes.clients.push(client);
  return client;
}

export function seedTicket(fakes: Fakes, overrides: Partial<TicketRecord> = {}) {
  const client = fakes.clients[0] ?? seedClient(fakes);
  const createdAt = new Date(Date.UTC(2026, 0, 1, 0, 0, fakes.tickets.length));
  const ticket: TicketRecord = {
    id: fakes.tickets.length + 1,
    title: `Chamado ${fakes.tickets.length + 1}`,
    description: 'Descrição suficientemente longa.',
    clientId: client.id,
    createdById: admin.id,
    priority: 'MEDIUM',
    status: 'OPEN',
    createdAt,
    updatedAt: createdAt,
    resolvedAt: null,
    client: { id: client.id, name: client.name },
    author: { id: admin.id, name: admin.name },
    ...overrides,
  };
  fakes.tickets.push(ticket);
  return ticket;
}
