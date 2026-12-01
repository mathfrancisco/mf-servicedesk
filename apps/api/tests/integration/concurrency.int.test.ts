import type { PrismaClient } from '@prisma/client';
import type { Connection, RowDataPacket } from 'mysql2/promise';
import { afterEach, describe, expect, test } from 'vitest';
import { createPrismaTicketRepository } from '../../src/modules/tickets/ticket.repository.js';
import type { TicketRepository } from '../../src/modules/tickets/ticket.types.js';
import { databaseName, openRawConnection } from './support/database.js';
import { makeClient, makeTicket, startScenario, ticketBody, useIntegrationDatabase } from './support/harness.js';

const db = useIntegrationDatabase();

const openConnections: Connection[] = [];
async function rawConnection() {
  const connection = await openRawConnection();
  openConnections.push(connection);
  return connection;
}
afterEach(async () => {
  // Roll back whatever a failed test left open (releases locks) before closing; never leaves a transaction behind.
  await Promise.all(openConnections.splice(0).map(async (connection) => {
    await connection.rollback().catch(() => undefined);
    await connection.end().catch(() => undefined);
  }));
});

/** Polls `check` until it is true or the deadline passes. Condition-based, no fixed sleeps. */
async function waitFor(description: string, check: () => Promise<boolean>, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timeout waiting for: ${description}`);
}

function withTimeout<T>(description: string, promise: Promise<T>, timeoutMs = 10_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for: ${description}`)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Counts how many sessions currently wait on a row lock of table `clients` in the test database (root, performance_schema). */
async function clientLockWaits(observer: Connection) {
  const [rows] = await observer.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS waits
       FROM performance_schema.data_lock_waits w
       JOIN performance_schema.data_locks l ON l.ENGINE_LOCK_ID = w.REQUESTING_ENGINE_LOCK_ID
      WHERE l.OBJECT_SCHEMA = ? AND l.OBJECT_NAME = 'clients'`,
    [databaseName()],
  );
  return Number(rows[0]!.waits);
}

async function waitingQueries(observer: Connection) {
  const [rows] = await observer.query<RowDataPacket[]>('SELECT waiting_query, blocking_query FROM sys.innodb_lock_waits WHERE locked_table_name = ?', ['clients']);
  return rows.map((row) => ({ waiting: String(row.waiting_query), blocking: row.blocking_query === null ? null : String(row.blocking_query) }));
}

describe('concurrent status changes (compare-and-set on the real repository)', () => {
  /** Real Prisma repository, but every findById waits until `parties` callers have read, so the reads provably overlap. */
  function overlappingReads(real: TicketRepository, parties: number) {
    const events: string[] = [];
    const everyoneRead = deferred();
    let reads = 0;
    const repository: TicketRepository = {
      ...real,
      async findById(id) {
        const ticket = await real.findById(id);
        events.push(`read:${ticket?.status}`);
        reads += 1;
        if (reads === parties) everyoneRead.resolve();
        await withTimeout(`${parties} concurrent reads of the previous status`, everyoneRead.promise);
        return ticket;
      },
      async transition(id, from, to, resolvedAt) {
        events.push(`write:${from}->${to}`);
        const result = await real.transition(id, from, to, resolvedAt);
        events.push(`done:${from}->${to}:${result ? 'applied' : 'rejected'}`);
        return result;
      },
    };
    return { repository, events };
  }

  test('two conflicting changes read the same previous status: exactly one wins, the other gets STATUS_CONFLICT, and the row matches the winner', async () => {
    const holder = { events: [] as string[] };
    const now = new Date('2026-04-01T09:15:30.456Z');
    const { admin, support, users } = await startScenarioWith(db.prisma, holder, now);
    const client = await makeClient(db.prisma);
    const ticket = await makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id, status: 'IN_PROGRESS', createdAt: new Date('2026-04-01T08:00:00.000Z') });

    const [toResolved, toOpen] = await Promise.all([
      support.patch(`/api/tickets/${ticket.id}/status`).send({ status: 'RESOLVED' }).then((response) => response),
      admin.patch(`/api/tickets/${ticket.id}/status`).send({ status: 'OPEN' }).then((response) => response),
    ]);

    // Overlap proof: both reads happened (and saw IN_PROGRESS) before any write started.
    expect(holder.events.slice(0, 2)).toEqual(['read:IN_PROGRESS', 'read:IN_PROGRESS']);
    expect(holder.events.slice(2).every((event) => event.startsWith('write:') || event.startsWith('done:'))).toBe(true);
    expect(holder.events.filter((event) => event.startsWith('write:'))).toHaveLength(2);

    expect([toResolved.status, toOpen.status].sort()).toEqual([200, 409]);
    const loser = toResolved.status === 409 ? toResolved : toOpen;
    expect(loser.body.error.code).toBe('STATUS_CONFLICT');
    expect(holder.events.filter((event) => event.endsWith(':applied'))).toHaveLength(1);
    expect(holder.events.filter((event) => event.endsWith(':rejected'))).toHaveLength(1);

    const row = await db.prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    if (toResolved.status === 200) {
      expect(toResolved.body.data).toMatchObject({ status: 'RESOLVED', resolvedAt: now.toISOString() });
      expect(row.status).toBe('RESOLVED');
      expect(row.resolvedAt?.toISOString()).toBe(now.toISOString());
    } else {
      expect(toOpen.body.data).toMatchObject({ status: 'OPEN', resolvedAt: null });
      expect(row.status).toBe('OPEN');
      expect(row.resolvedAt).toBeNull();
    }
  });

  test('two identical changes (IN_PROGRESS to RESOLVED) overlap: one applies, one STATUS_CONFLICT, resolvedAt set exactly once', async () => {
    const holder = { events: [] as string[] };
    const now = new Date('2026-04-02T10:00:00.000Z');
    const { admin, support, users } = await startScenarioWith(db.prisma, holder, now);
    const client = await makeClient(db.prisma);
    const ticket = await makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id, status: 'IN_PROGRESS' });

    const responses = await Promise.all([
      admin.patch(`/api/tickets/${ticket.id}/status`).send({ status: 'RESOLVED' }).then((response) => response),
      support.patch(`/api/tickets/${ticket.id}/status`).send({ status: 'RESOLVED' }).then((response) => response),
    ]);

    expect(holder.events.slice(0, 2)).toEqual(['read:IN_PROGRESS', 'read:IN_PROGRESS']);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(responses.find((response) => response.status === 409)!.body.error.code).toBe('STATUS_CONFLICT');
    const row = await db.prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(row).toMatchObject({ status: 'RESOLVED' });
    expect(row.resolvedAt?.toISOString()).toBe(now.toISOString());
  });

  test('a stale reader loses against a change committed after its read, without overwriting it', async () => {
    // Deterministic variant of the race: reader A reads OPEN, then B moves the ticket on, then A writes OPEN -> IN_PROGRESS.
    const { users } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    const ticket = await makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id, status: 'OPEN' });
    const repository = createPrismaTicketRepository(db.prisma);

    const readByA = await repository.findById(ticket.id);
    expect(readByA?.status).toBe('OPEN');
    expect(await repository.transition(ticket.id, 'OPEN', 'IN_PROGRESS', null)).not.toBeNull(); // B wins
    expect(await repository.transition(ticket.id, readByA!.status, 'IN_PROGRESS', null)).toBeNull(); // A is stale

    const resolvedAt = new Date('2026-04-03T00:00:00.000Z');
    expect(await repository.transition(ticket.id, 'IN_PROGRESS', 'RESOLVED', resolvedAt)).not.toBeNull();
    expect(await repository.transition(ticket.id, 'IN_PROGRESS', 'OPEN', null)).toBeNull();
    expect(await db.prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } })).toMatchObject({ status: 'RESOLVED', resolvedAt });
  });

  function startScenarioWith(prisma: PrismaClient, holder: { events: string[] }, now: Date) {
    const { repository, events } = overlappingReads(createPrismaTicketRepository(prisma), 2);
    holder.events = events;
    return startScenario(prisma, { tickets: repository, now: () => now });
  }
});

describe('ticket creation versus client deactivation (row lock + REPEATABLE READ)', () => {
  test('MySQL semantics relied on by ticket.repository.create: under REPEATABLE READ a locking read sees the newest commit, a plain read does not', async () => {
    const client = await makeClient(db.prisma);
    const reader = await rawConnection();
    const [levels] = await reader.query<RowDataPacket[]>('SELECT @@transaction_isolation AS level');
    expect(levels[0]).toMatchObject({ level: 'REPEATABLE-READ' });

    await reader.beginTransaction();
    const [first] = await reader.query<RowDataPacket[]>('SELECT active FROM clients WHERE id = ?', [client.id]);
    expect(Number(first[0]!.active)).toBe(1); // snapshot established here

    await db.prisma.client.update({ where: { id: client.id }, data: { active: false } }); // committed by another connection

    const [stale] = await reader.query<RowDataPacket[]>('SELECT active FROM clients WHERE id = ?', [client.id]);
    expect(Number(stale[0]!.active)).toBe(1); // consistent read keeps the old snapshot
    const [locked] = await reader.query<RowDataPacket[]>('SELECT active FROM clients WHERE id = ? FOR UPDATE', [client.id]);
    expect(Number(locked[0]!.active)).toBe(0); // locking read sees the newest committed value
    await reader.rollback();
  });

  test('b1: deactivation holds the row lock (uncommitted) -> creation waits on the lock, then answers 409 CLIENT_INACTIVE and inserts nothing', async () => {
    const { admin } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma, { name: 'Cliente Corrida B1' });
    const deactivator = await rawConnection();
    const observer = await rawConnection();

    await deactivator.beginTransaction();
    await deactivator.query('UPDATE clients SET active = 0 WHERE id = ?', [client.id]); // lock held, not committed

    let settled = false;
    const creation = admin.post('/api/tickets').send(ticketBody(client.id)).then((response) => {
      settled = true;
      return response;
    });

    await waitFor('ticket creation waiting on the clients row lock', async () => (await clientLockWaits(observer)) > 0);
    const queries = await waitingQueries(observer);
    expect(queries.some((entry) => /FOR UPDATE/i.test(entry.waiting) && /clients/i.test(entry.waiting))).toBe(true);
    expect(settled).toBe(false); // still blocked, no answer yet
    expect(await db.prisma.ticket.count()).toBe(0);

    await deactivator.commit();
    const response = await withTimeout('creation response after the deactivation commit', creation);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CLIENT_INACTIVE');
    expect(await db.prisma.ticket.count()).toBe(0);
    expect(await db.prisma.client.findUniqueOrThrow({ where: { id: client.id } })).toMatchObject({ active: false });
  });

  test('b1 variant: the deactivation rolls back -> the waiting creation succeeds on the still-active client', async () => {
    const { admin } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma, { name: 'Cliente Corrida Rollback' });
    const deactivator = await rawConnection();
    const observer = await rawConnection();
    await deactivator.beginTransaction();
    await deactivator.query('UPDATE clients SET active = 0 WHERE id = ?', [client.id]);

    const creation = admin.post('/api/tickets').send(ticketBody(client.id)).then((response) => response);
    await waitFor('ticket creation waiting on the clients row lock', async () => (await clientLockWaits(observer)) > 0);
    await deactivator.rollback();

    const response = await withTimeout('creation response after rollback', creation);
    expect(response.status).toBe(201);
    expect(await db.prisma.ticket.count()).toBe(1);
    expect(await db.prisma.client.findUniqueOrThrow({ where: { id: client.id } })).toMatchObject({ active: true });
  });

  test('b2: creation holds the row lock (before its insert commits) -> deactivation waits until the ticket is committed', async () => {
    const reachedInsert = deferred();
    const releaseInsert = deferred();
    const gatedPrisma = gateTicketInsert(db.prisma, reachedInsert.resolve, releaseInsert.promise);
    const { admin } = await startScenario(db.prisma, { tickets: createPrismaTicketRepository(gatedPrisma) });
    const client = await makeClient(db.prisma, { name: 'Cliente Corrida B2' });
    const observer = await rawConnection();

    const creation = admin.post('/api/tickets').send(ticketBody(client.id)).then((response) => response);
    await withTimeout('creation reaching its insert while holding the lock', reachedInsert.promise);
    expect(await clientLockWaits(observer)).toBe(0); // nobody is waiting yet: creation owns the lock

    let deactivationSettled = false;
    const deactivation = admin.patch(`/api/clients/${client.id}`).send({ active: false }).then((response) => {
      deactivationSettled = true;
      return response;
    });
    await waitFor('client deactivation waiting on the row lock held by ticket creation', async () => (await clientLockWaits(observer)) > 0);
    const queries = await waitingQueries(observer);
    expect(queries.some((entry) => /^\s*UPDATE\b/i.test(entry.waiting) && /clients/i.test(entry.waiting))).toBe(true);
    expect(deactivationSettled).toBe(false);
    expect(await db.prisma.ticket.count()).toBe(0); // the ticket is not committed yet
    expect((await db.prisma.client.findUniqueOrThrow({ where: { id: client.id } })).active).toBe(true);

    releaseInsert.resolve();
    const [created, deactivated] = await withTimeout('both requests finishing', Promise.all([creation, deactivation]));
    expect(created.status).toBe(201);
    expect(deactivated.status).toBe(200);
    expect(await db.prisma.ticket.count({ where: { clientId: client.id } })).toBe(1);
    expect(await db.prisma.client.findUniqueOrThrow({ where: { id: client.id } })).toMatchObject({ active: false });

    const next = await admin.post('/api/tickets').send(ticketBody(client.id)).expect(409);
    expect(next.body.error.code).toBe('CLIENT_INACTIVE');
  });

  test('parallel creations for one client all succeed (serialised by the lock, no deadlock) with unique protocol numbers', async () => {
    const { admin, support } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    const responses = await Promise.all(
      Array.from({ length: 12 }, (_, index) => (index % 2 ? admin : support).post('/api/tickets').send(ticketBody(client.id, { title: `Chamado paralelo ${index}` })).then((response) => response)),
    );
    expect(responses.map((response) => response.status)).toEqual(Array(12).fill(201));
    expect(new Set(responses.map((response) => response.body.data.id)).size).toBe(12);
    expect(await db.prisma.ticket.count()).toBe(12);
  });
});

/**
 * Wraps a PrismaClient so the ticket INSERT inside the creation transaction pauses after the `SELECT ... FOR UPDATE`
 * has taken the client row lock. Test-only: the application code is untouched.
 */
function gateTicketInsert(prisma: PrismaClient, onReached: () => void, release: Promise<void>): PrismaClient {
  const forward = (target: object, property: string | symbol) => {
    const value = Reflect.get(target, property, target);
    return typeof value === 'function' ? value.bind(target) : value;
  };
  const gateTransaction = (tx: object) =>
    new Proxy(tx, {
      get(target, property) {
        if (property !== 'ticket') return forward(target, property);
        const model = Reflect.get(target, property, target) as object;
        return new Proxy(model, {
          get(modelTarget, modelProperty) {
            if (modelProperty !== 'create') return forward(modelTarget, modelProperty);
            return async (args: unknown) => {
              onReached();
              await release;
              return (modelTarget as { create(args: unknown): Promise<unknown> }).create(args);
            };
          },
        });
      },
    });
  return new Proxy(prisma, {
    get(target, property) {
      if (property !== '$transaction') return forward(target, property);
      return (argument: unknown, ...rest: unknown[]) => {
        const run = target.$transaction as unknown as (...args: unknown[]) => unknown;
        return typeof argument === 'function'
          ? run.call(target, (tx: object) => (argument as (tx: object) => unknown)(gateTransaction(tx)), ...rest)
          : run.call(target, argument, ...rest);
      };
    },
  });
}
