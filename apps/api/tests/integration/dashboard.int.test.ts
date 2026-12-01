import { describe, expect, test } from 'vitest';
import { resetDatabase } from './support/database.js';
import { collectValues, makeClient, makeTicket, startScenario, useIntegrationDatabase } from './support/harness.js';

const db = useIntegrationDatabase();

const minute = 60_000;
const base = Date.UTC(2026, 1, 1, 8, 0, 0);

type Seed = { status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'; priority: 'LOW' | 'MEDIUM' | 'HIGH'; resolutionMinutes?: number };

async function insertTickets(seeds: Seed[]) {
  const scenario = await startScenario(db.prisma);
  const { users } = scenario;
  const client = await makeClient(db.prisma, { name: 'Cliente Dashboard' });
  await db.prisma.ticket.createMany({
    data: seeds.map((seed, index) => {
      const createdAt = new Date(base + index * minute);
      return {
        clientId: client.id,
        createdById: users.admin.id,
        title: `Chamado dashboard ${index}`,
        description: 'Descrição suficientemente longa.',
        status: seed.status,
        priority: seed.priority,
        createdAt,
        updatedAt: createdAt,
        resolvedAt: seed.status === 'RESOLVED' ? new Date(createdAt.getTime() + (seed.resolutionMinutes ?? 0) * minute) : null,
      };
    }),
  });
  return scenario;
}

async function fetchDashboard() {
  const { admin } = await startScenario(db.prisma);
  return (await admin.get('/api/dashboard').expect(200)).body.data;
}

async function dashboardOf(seeds: Seed[]) {
  const { admin } = await insertTickets(seeds);
  return (await admin.get('/api/dashboard').expect(200)).body.data;
}

describe('dashboard against MySQL', () => {
  test('TC-021 an empty database returns numeric zeros and a null average', async () => {
    const data = await fetchDashboard();
    expect(data).toEqual({
      totalTickets: 0,
      openTickets: 0,
      inProgressTickets: 0,
      resolvedTickets: 0,
      resolutionRate: 0,
      averageResolutionHours: null,
      byPriority: { LOW: 0, MEDIUM: 0, HIGH: 0 },
    });
    for (const value of collectValues(data)) expect(value === null || typeof value === 'number').toBe(true);
  });

  test('TC-022 a known dataset of 130 tickets (more than one page) produces every expected number', async () => {
    // Independent bookkeeping: 60 OPEN + 40 IN_PROGRESS + 30 RESOLVED; 50 LOW + 45 MEDIUM + 35 HIGH.
    // Resolved durations: 10 x 30 min, 10 x 90 min, 5 x 100 min, 5 x 45 min => 1925 min / 30 = 64.1667 min = 1.0694 h.
    const durations = [...Array(10).fill(30), ...Array(10).fill(90), ...Array(5).fill(100), ...Array(5).fill(45)] as number[];
    const seeds: Seed[] = Array.from({ length: 130 }, (_, index) => ({
      status: index < 60 ? 'OPEN' : index < 100 ? 'IN_PROGRESS' : 'RESOLVED',
      priority: index < 50 ? 'LOW' : index < 95 ? 'MEDIUM' : 'HIGH',
      ...(index >= 100 ? { resolutionMinutes: durations[index - 100]! } : {}),
    }));
    const data = await dashboardOf(seeds);

    expect(data).toEqual({
      totalTickets: 130,
      openTickets: 60,
      inProgressTickets: 40,
      resolvedTickets: 30,
      resolutionRate: 23.08, // 30/130 = 23.0769...
      averageResolutionHours: 1.07, // 1925/30/60 = 1.0694...
      byPriority: { LOW: 50, MEDIUM: 45, HIGH: 35 },
    });
    expect(data.openTickets + data.inProgressTickets + data.resolvedTickets).toBe(data.totalTickets);
    expect(data.byPriority.LOW + data.byPriority.MEDIUM + data.byPriority.HIGH).toBe(data.totalTickets);
    expect(await db.prisma.ticket.count()).toBe(130); // really more than one default page of 20 / max page of 100
    for (const value of collectValues(data)) expect(typeof value).toBe('number');
  });

  test.each([
    { name: '30 and 90 minutes average to 1 hour', minutes: [30, 90], expected: 1 },
    { name: 'a single 10 minute resolution is 0.17 hours', minutes: [10], expected: 0.17 },
    { name: '100 minutes rounds to 1.67 hours', minutes: [100], expected: 1.67 },
    { name: '45 and 50 minutes (47.5 min) round to 0.79 hours', minutes: [45, 50], expected: 0.79 },
    { name: '2 days 3 hours is 51 hours', minutes: [51 * 60], expected: 51 },
    { name: '1 minute is 0.02 hours', minutes: [1], expected: 0.02 },
  ])('average resolution hours: $name', async ({ minutes, expected }) => {
    await resetDatabase(db.prisma);
    const data = await dashboardOf(minutes.map((resolutionMinutes) => ({ status: 'RESOLVED', priority: 'MEDIUM', resolutionMinutes })));
    expect(data.averageResolutionHours).toBe(expected);
    expect(typeof data.averageResolutionHours).toBe('number');
    expect(data.resolvedTickets).toBe(minutes.length);
    expect(data.resolutionRate).toBe(100);
  });

  test('only RESOLVED tickets enter the average; open and in-progress tickets do not dilute it', async () => {
    const data = await dashboardOf([
      { status: 'RESOLVED', priority: 'LOW', resolutionMinutes: 120 },
      { status: 'OPEN', priority: 'LOW' },
      { status: 'IN_PROGRESS', priority: 'HIGH' },
    ]);
    expect(data).toMatchObject({ totalTickets: 3, resolvedTickets: 1, averageResolutionHours: 2, resolutionRate: 33.33 });
  });

  test('a reopened ticket leaves the resolved set and the dashboard refetch reflects every change', async () => {
    let current = new Date(base);
    const { admin, users } = await startScenario(db.prisma, { now: () => current });
    const client = await makeClient(db.prisma, { name: 'Cliente Reabertura' });
    const make = (offsetMinutes: number) =>
      makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id, status: 'IN_PROGRESS', createdAt: new Date(base + offsetMinutes * minute) });
    const first = await make(0);
    const second = await make(0);
    const dashboard = async () => (await admin.get('/api/dashboard').expect(200)).body.data;

    expect(await dashboard()).toMatchObject({ totalTickets: 2, inProgressTickets: 2, resolvedTickets: 0, averageResolutionHours: null, resolutionRate: 0 });

    current = new Date(base + 60 * minute);
    await admin.patch(`/api/tickets/${first.id}/status`).send({ status: 'RESOLVED' }).expect(200);
    expect(await dashboard()).toMatchObject({ inProgressTickets: 1, resolvedTickets: 1, averageResolutionHours: 1, resolutionRate: 50 });

    current = new Date(base + 180 * minute);
    await admin.patch(`/api/tickets/${second.id}/status`).send({ status: 'RESOLVED' }).expect(200);
    expect(await dashboard()).toMatchObject({ inProgressTickets: 0, resolvedTickets: 2, averageResolutionHours: 2, resolutionRate: 100 });

    await admin.patch(`/api/tickets/${second.id}/status`).send({ status: 'OPEN' }).expect(200);
    expect(await dashboard()).toMatchObject({ openTickets: 1, resolvedTickets: 1, averageResolutionHours: 1, resolutionRate: 50 });

    await admin.patch(`/api/tickets/${first.id}/status`).send({ status: 'OPEN' }).expect(200);
    expect(await dashboard()).toMatchObject({ totalTickets: 2, openTickets: 2, resolvedTickets: 0, averageResolutionHours: null, resolutionRate: 0 });

    const created = await admin.post('/api/tickets').send({ title: 'Novo chamado do dia', description: 'Descrição suficientemente longa.', clientId: client.id, priority: 'HIGH' }).expect(201);
    expect(created.status).toBe(201);
    expect(await dashboard()).toMatchObject({ totalTickets: 3, openTickets: 3, byPriority: { LOW: 0, MEDIUM: 2, HIGH: 1 } });
  });
});
