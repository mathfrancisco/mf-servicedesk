import type { Express } from 'express';
import { hash } from 'bcryptjs';
import type { Client, Prisma, PrismaClient, Ticket } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { createApp } from '../../../src/app.js';
import { createPrismaDependencies } from '../../../src/dependencies.js';
import type { AuthConfig } from '../../../src/modules/auth/auth.types.js';
import { createTestPrisma, resetDatabase } from './database.js';

export const authConfig: AuthConfig = {
  jwtSecret: 'integration-secret-that-is-long-enough-for-jwt-signing',
  appOrigin: 'http://localhost:3000',
};

export const fixturePassword = 'Integration-Pass-1!';
let passwordHash: Promise<string> | undefined;
const hashedPassword = () => (passwordHash ??= hash(fixturePassword, 4));

/** One PrismaClient per test file; every test starts from an empty database. */
export function useIntegrationDatabase() {
  const context = { prisma: undefined as unknown as PrismaClient };
  beforeAll(() => {
    context.prisma = createTestPrisma();
  });
  beforeEach(async () => {
    await resetDatabase(context.prisma);
  });
  afterAll(async () => {
    await context.prisma.$disconnect();
  });
  return context;
}

export type AppOverrides = Partial<Parameters<typeof createApp>[0]>;

/** A new app (and therefore a new login rate-limit window) wired to the real Prisma repositories. */
export function buildApp(prisma: PrismaClient, overrides: AppOverrides = {}): Express {
  return createApp({ ...createPrismaDependencies(prisma), auth: authConfig, ...overrides });
}

export async function seedUsers(prisma: PrismaClient) {
  const passwordHash = await hashedPassword();
  const admin = await prisma.user.create({ data: { name: 'Ana Admin Demo', email: 'admin@example.com', passwordHash, role: 'ADMIN' } });
  const support = await prisma.user.create({ data: { name: 'Sara Suporte Demo', email: 'support@example.com', passwordHash, role: 'SUPPORT' } });
  const inactive = await prisma.user.create({ data: { name: 'Ivo Inativo Demo', email: 'inactive@example.com', passwordHash, role: 'SUPPORT', active: false } });
  return { admin, support, inactive };
}

export async function login(app: Express, email: string, password = fixturePassword) {
  const response = await request(app).post('/api/auth/login').send({ email, password });
  if (response.status !== 200) throw new Error(`login de fixture falhou: ${response.status}`);
  const cookie = response.headers['set-cookie'];
  return (Array.isArray(cookie) ? cookie[0]! : cookie!).split(';')[0]!;
}

/** Supertest wrapper that sends the session cookie. */
export function session(app: Express, cookie: string) {
  return {
    cookie,
    get: (path: string) => request(app).get(path).set('Cookie', cookie),
    post: (path: string) => request(app).post(path).set('Cookie', cookie),
    patch: (path: string) => request(app).patch(path).set('Cookie', cookie),
  };
}

export type Session = ReturnType<typeof session>;

/** Seeds both users, builds a fresh app and signs both in through the real /api/auth/login. */
export async function startScenario(prisma: PrismaClient, overrides: AppOverrides = {}) {
  const users = await seedUsers(prisma);
  const app = buildApp(prisma, overrides);
  const admin = session(app, await login(app, users.admin.email));
  const support = session(app, await login(app, users.support.email));
  return { app, users, admin, support };
}

export function makeClient(prisma: PrismaClient, data: Partial<Prisma.ClientUncheckedCreateInput> = {}): Promise<Client> {
  return prisma.client.create({ data: { name: 'Cliente Demo', ...data } });
}

export function makeTicket(
  prisma: PrismaClient,
  data: Pick<Prisma.TicketUncheckedCreateInput, 'clientId' | 'createdById'> & Partial<Prisma.TicketUncheckedCreateInput>,
): Promise<Ticket> {
  return prisma.ticket.create({ data: { title: 'Chamado de teste', description: 'Descrição suficientemente longa.', ...data } });
}

export const ticketBody = (clientId: number, extra: Record<string, unknown> = {}) => ({
  title: 'Falha na integração da API',
  description: 'A integração apresenta timeout.',
  clientId,
  ...extra,
});

/** Walks a JSON value and returns every key/string, for leak scans (hashes, secrets). */
export function collectStrings(value: unknown, found: string[] = []): string[] {
  if (typeof value === 'string') found.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collectStrings(item, found));
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      found.push(key);
      collectStrings(item, found);
    }
  }
  return found;
}

export function collectValues(value: unknown, found: unknown[] = []): unknown[] {
  if (Array.isArray(value)) value.forEach((item) => collectValues(item, found));
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => collectValues(item, found));
  else found.push(value);
  return found;
}
