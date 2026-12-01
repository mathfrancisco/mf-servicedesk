import { describe, expect, test } from 'vitest';
import type { TicketStatus } from '../../src/modules/tickets/ticket.types.js';
import { resetDatabase } from './support/database.js';
import { makeClient, makeTicket, startScenario, useIntegrationDatabase } from './support/harness.js';

const db = useIntegrationDatabase();

function createClock(start = '2026-03-10T12:00:00.000Z') {
  let current = new Date(start);
  return {
    now: () => new Date(current),
    set: (iso: string) => {
      current = new Date(iso);
    },
  };
}

const longAgo = new Date('2020-01-01T00:00:00.000Z');
const snapshot = (id: number) => db.prisma.ticket.findUniqueOrThrow({ where: { id } });

async function openTicket(status: TicketStatus = 'OPEN', clientOverrides: { active?: boolean } = {}, clock = createClock()) {
  const scenario = await startScenario(db.prisma, { now: clock.now });
  const client = await makeClient(db.prisma, { name: 'Cliente Status Demo', ...clientOverrides });
  const resolvedAt = status === 'RESOLVED' ? new Date('2026-03-01T00:00:00.000Z') : null;
  const ticket = await makeTicket(db.prisma, { clientId: client.id, createdById: scenario.users.admin.id, status, resolvedAt, createdAt: new Date('2026-03-01T00:00:00.000Z') });
  await db.prisma.ticket.update({ where: { id: ticket.id }, data: { updatedAt: longAgo } });
  return { ...scenario, client, ticket, clock };
}

describe('ticket status lifecycle against MySQL', () => {
  test('TC-014 TC-015 TC-017 TC-018 TC-019 full lifecycle with database values checked after every step', async () => {
    const clock = createClock('2026-03-10T12:00:00.000Z');
    const { admin, support, ticket } = await openTicket('OPEN', {}, clock);
    const url = `/api/tickets/${ticket.id}/status`;
    expect(await snapshot(ticket.id)).toMatchObject({ status: 'OPEN', resolvedAt: null });

    // TC-014 OPEN -> IN_PROGRESS
    await db.prisma.ticket.update({ where: { id: ticket.id }, data: { updatedAt: longAgo } });
    const started = await support.patch(url).send({ status: 'IN_PROGRESS' }).expect(200);
    expect(started.body.data).toMatchObject({ id: ticket.id, status: 'IN_PROGRESS', resolvedAt: null });
    let row = await snapshot(ticket.id);
    expect(row).toMatchObject({ status: 'IN_PROGRESS', resolvedAt: null });
    expect(row.updatedAt.getTime()).toBeGreaterThan(longAgo.getTime());

    // IN_PROGRESS -> OPEN (allowed by the state machine) and back
    await admin.patch(url).send({ status: 'OPEN' }).expect(200);
    expect(await snapshot(ticket.id)).toMatchObject({ status: 'OPEN', resolvedAt: null });
    await admin.patch(url).send({ status: 'IN_PROGRESS' }).expect(200);

    // TC-015 + TC-018 IN_PROGRESS -> RESOLVED fills resolvedAt with the service clock
    clock.set('2026-03-10T15:30:45.123Z');
    await db.prisma.ticket.update({ where: { id: ticket.id }, data: { updatedAt: longAgo } });
    const resolved = await support.patch(url).send({ status: 'RESOLVED' }).expect(200);
    expect(resolved.body.data).toMatchObject({ status: 'RESOLVED', resolvedAt: '2026-03-10T15:30:45.123Z' });
    row = await snapshot(ticket.id);
    expect(row.status).toBe('RESOLVED');
    expect(row.resolvedAt?.toISOString()).toBe('2026-03-10T15:30:45.123Z');
    expect(row.updatedAt.getTime()).toBeGreaterThan(longAgo.getTime());
    expect(row.createdAt.toISOString()).toBe('2026-03-01T00:00:00.000Z');

    // TC-017 + TC-019 reopening clears resolvedAt
    await db.prisma.ticket.update({ where: { id: ticket.id }, data: { updatedAt: longAgo } });
    const reopened = await admin.patch(url).send({ status: 'OPEN' }).expect(200);
    expect(reopened.body.data).toMatchObject({ status: 'OPEN', resolvedAt: null });
    row = await snapshot(ticket.id);
    expect(row).toMatchObject({ status: 'OPEN', resolvedAt: null });
    expect(row.updatedAt.getTime()).toBeGreaterThan(longAgo.getTime());

    // a second resolution uses the new clock value, not the old one
    clock.set('2026-03-11T08:00:00.000Z');
    await admin.patch(url).send({ status: 'IN_PROGRESS' }).expect(200);
    await admin.patch(url).send({ status: 'RESOLVED' }).expect(200);
    expect((await snapshot(ticket.id)).resolvedAt?.toISOString()).toBe('2026-03-11T08:00:00.000Z');
  });

  test('TC-016 and the other forbidden transitions answer 409 and leave status, resolvedAt and updatedAt unchanged', async () => {
    const forbidden: [TicketStatus, TicketStatus][] = [
      ['OPEN', 'RESOLVED'], ['OPEN', 'OPEN'], ['IN_PROGRESS', 'IN_PROGRESS'], ['RESOLVED', 'IN_PROGRESS'], ['RESOLVED', 'RESOLVED'],
    ];
    for (const [from, to] of forbidden) {
      await resetDatabase(db.prisma);
      const { admin, ticket } = await openTicket(from);
      const before = await snapshot(ticket.id);
      const response = await admin.patch(`/api/tickets/${ticket.id}/status`).send({ status: to });
      expect(response.status, `${from} -> ${to}`).toBe(409);
      expect(response.body.error.code).toBe('INVALID_STATUS_TRANSITION');
      expect(await snapshot(ticket.id), `${from} -> ${to}`).toEqual(before);
    }
  });

  test('invalid status payloads are 400 and change nothing', async () => {
    const { admin, ticket } = await openTicket('OPEN');
    const before = await snapshot(ticket.id);
    for (const body of [{}, { status: 'CLOSED' }, { status: 'open' }, { status: null }, { status: 'IN_PROGRESS', resolvedAt: '2026-01-01T00:00:00.000Z' }, { status: 'IN_PROGRESS', extra: true }]) {
      const response = await admin.patch(`/api/tickets/${ticket.id}/status`).send(body);
      expect(response.status, JSON.stringify(body)).toBe(400);
    }
    expect(await snapshot(ticket.id)).toEqual(before);
  });

  test('tickets of an inactive client can still be resolved and reopened', async () => {
    const { admin, support, ticket, client } = await openTicket('IN_PROGRESS', { active: false });
    const url = `/api/tickets/${ticket.id}/status`;
    expect(client.active).toBe(false);
    await support.patch(url).send({ status: 'RESOLVED' }).expect(200);
    expect(await snapshot(ticket.id)).toMatchObject({ status: 'RESOLVED' });
    expect((await snapshot(ticket.id)).resolvedAt).not.toBeNull();
    await admin.patch(url).send({ status: 'OPEN' }).expect(200);
    expect(await snapshot(ticket.id)).toMatchObject({ status: 'OPEN', resolvedAt: null });
    await admin.patch(url).send({ status: 'IN_PROGRESS' }).expect(200);
    expect(await db.prisma.client.findUniqueOrThrow({ where: { id: client.id } })).toMatchObject({ active: false });
  });

  test('a status change does not touch other tickets', async () => {
    const { admin, ticket, client, users } = await openTicket('OPEN');
    const sibling = await makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id, title: 'Chamado irmão' });
    const before = await snapshot(sibling.id);
    await admin.patch(`/api/tickets/${ticket.id}/status`).send({ status: 'IN_PROGRESS' }).expect(200);
    expect(await snapshot(sibling.id)).toEqual(before);
  });
});
