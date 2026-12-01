import { Prisma } from '@prisma/client';
import type { RowDataPacket } from 'mysql2/promise';
import { describe, expect, test } from 'vitest';
import { createTestPrisma, openRawConnection } from './support/database.js';
import { makeClient, makeTicket, startScenario, ticketBody, useIntegrationDatabase } from './support/harness.js';

const db = useIntegrationDatabase();

async function constraintFailure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
  return error as Prisma.PrismaClientKnownRequestError;
}

describe('foreign keys and integrity (ON DELETE/UPDATE RESTRICT)', () => {
  test('a ticket cannot point to a missing client or a missing author', async () => {
    const { users } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    const base = { title: 'Chamado órfão', description: 'Descrição suficientemente longa.' };
    expect((await constraintFailure(db.prisma.ticket.create({ data: { ...base, clientId: 9999, createdById: users.admin.id } }))).code).toBe('P2003');
    expect((await constraintFailure(db.prisma.ticket.create({ data: { ...base, clientId: client.id, createdById: 9999 } }))).code).toBe('P2003');
    expect(await db.prisma.ticket.count()).toBe(0);
  });

  test('a client or a user that has tickets cannot be deleted; without tickets they can', async () => {
    const { users } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    const spare = await makeClient(db.prisma, { name: 'Cliente Sem Chamados' });
    await makeTicket(db.prisma, { clientId: client.id, createdById: users.support.id });

    expect((await constraintFailure(db.prisma.client.delete({ where: { id: client.id } }))).code).toBe('P2003');
    expect((await constraintFailure(db.prisma.user.delete({ where: { id: users.support.id } }))).code).toBe('P2003');
    expect(await db.prisma.client.count({ where: { id: client.id } })).toBe(1);
    expect(await db.prisma.user.count({ where: { id: users.support.id } })).toBe(1);
    expect(await db.prisma.ticket.count()).toBe(1);

    await db.prisma.client.delete({ where: { id: spare.id } });
    await db.prisma.user.delete({ where: { id: users.inactive.id } });
    expect(await db.prisma.client.count({ where: { id: spare.id } })).toBe(0);
  });

  test('raw SQL hits the same constraints: errno 1452 on orphan insert, 1451 on delete, 1451 on key update', async () => {
    const { users } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    const ticket = await makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id });
    const raw = await openRawConnection();
    try {
      const errno = async (sql: string, values: unknown[] = []) => {
        try {
          await raw.query(sql, values);
          return 0;
        } catch (error) {
          return (error as { errno: number }).errno;
        }
      };
      const now = '2026-01-01 00:00:00.000';
      expect(await errno('INSERT INTO tickets (client_id, created_by, title, description, updated_at) VALUES (?, ?, ?, ?, ?)', [9999, users.admin.id, 'Titulo orfao', 'Descricao orfa longa', now])).toBe(1452);
      expect(await errno('DELETE FROM clients WHERE id = ?', [client.id])).toBe(1451);
      expect(await errno('DELETE FROM users WHERE id = ?', [users.admin.id])).toBe(1451);
      expect(await errno('UPDATE clients SET id = 9000 WHERE id = ?', [client.id])).toBe(1451);
      expect(await errno('UPDATE tickets SET status = ? WHERE id = ?', ['CLOSED', ticket.id])).not.toBe(0); // enum rejects unknown values
    } finally {
      await raw.end();
    }
    expect(await db.prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } })).toEqual(ticket);
  });

  test('users.email is unique', async () => {
    await startScenario(db.prisma);
    const error = await constraintFailure(db.prisma.user.create({ data: { name: 'Outra Pessoa', email: 'admin@example.com', passwordHash: 'x', role: 'SUPPORT' } }));
    expect(error.code).toBe('P2002');
  });
});

describe('persistence', () => {
  test('a brand-new PrismaClient reads back what the API wrote', async () => {
    const { admin, users } = await startScenario(db.prisma);
    const client = (await admin.post('/api/clients').send({ name: 'Cliente Persistente', company: 'Empresa Persistente', email: 'persistente@example.com', phone: '1199' }).expect(201)).body.data;
    const ticket = (await admin.post('/api/tickets').send(ticketBody(client.id, { priority: 'HIGH' })).expect(201)).body.data;
    await admin.patch(`/api/tickets/${ticket.id}/status`).send({ status: 'IN_PROGRESS' }).expect(200);

    const fresh = createTestPrisma();
    try {
      const readClient = await fresh.client.findUniqueOrThrow({ where: { id: client.id } });
      expect(readClient).toMatchObject({ name: 'Cliente Persistente', company: 'Empresa Persistente', email: 'persistente@example.com', phone: '1199', active: true });
      const readTicket = await fresh.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
      expect(readTicket).toMatchObject({ clientId: client.id, createdById: users.admin.id, priority: 'HIGH', status: 'IN_PROGRESS', resolvedAt: null });
      expect(readTicket.title).toBe('Falha na integração da API');
      expect(await fresh.user.count()).toBe(3);
    } finally {
      await fresh.$disconnect();
    }
  });

  test('dates round-trip as UTC even when the process timezone is not UTC', async () => {
    // The integration config runs the tests with TZ=America/Sao_Paulo; prove that it took effect, or the test proves little.
    expect(new Date('2026-01-15T12:00:00.000Z').getHours()).not.toBe(12);

    const { admin, users } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    const createdAt = new Date('2026-03-01T23:59:59.123Z');
    const resolvedAt = new Date('2026-03-02T00:00:00.001Z');
    const ticket = await makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id, status: 'RESOLVED', createdAt, updatedAt: createdAt, resolvedAt });

    const raw = await openRawConnection();
    try {
      const [rows] = await raw.query<RowDataPacket[]>('SELECT created_at, resolved_at FROM tickets WHERE id = ?', [ticket.id]);
      expect(rows[0]).toMatchObject({ created_at: '2026-03-01 23:59:59.123', resolved_at: '2026-03-02 00:00:00.001' }); // stored as UTC wall time
    } finally {
      await raw.end();
    }

    const read = await db.prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(read.createdAt.toISOString()).toBe('2026-03-01T23:59:59.123Z');
    expect(read.resolvedAt?.toISOString()).toBe('2026-03-02T00:00:00.001Z');
    const body = (await admin.get(`/api/tickets/${ticket.id}`).expect(200)).body.data;
    expect(body.createdAt).toBe('2026-03-01T23:59:59.123Z');
    expect(body.resolvedAt).toBe('2026-03-02T00:00:00.001Z');
  });

  test('automatic timestamps are UTC "now" (compared with the database UTC clock), updatedAt starts equal to createdAt', async () => {
    const { admin } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    const created = (await admin.post('/api/tickets').send(ticketBody(client.id)).expect(201)).body.data;

    const raw = await openRawConnection();
    try {
      const [rows] = await raw.query<RowDataPacket[]>('SELECT created_at, updated_at, UNIX_TIMESTAMP(UTC_TIMESTAMP()) AS utc_now FROM tickets WHERE id = ?', [created.id]);
      const stored = rows[0]!;
      const storedMillis = Date.parse(`${String(stored.created_at).replace(' ', 'T')}Z`);
      expect(Math.abs(storedMillis - Number(stored.utc_now) * 1000)).toBeLessThan(120_000);
      expect(stored.updated_at).toBe(stored.created_at);
    } finally {
      await raw.end();
    }
    expect(Math.abs(Date.parse(created.createdAt) - Date.now())).toBeLessThan(120_000);
  });
});
