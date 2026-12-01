import request from 'supertest';
import { describe, expect, test } from 'vitest';
import { cookieFor, createTestApp, seedTicket } from './support/fakes.js';

describe('dashboard API', () => {
  test('requires a session', async () => {
    await request(createTestApp().app).get('/api/dashboard').expect(401);
  });

  test('returns zeros and a null average for an empty database', async () => {
    const response = await request(createTestApp().app).get('/api/dashboard').set('Cookie', cookieFor(2)).expect(200);
    expect(response.body).toEqual({
      data: {
        totalTickets: 0,
        openTickets: 0,
        inProgressTickets: 0,
        resolvedTickets: 0,
        resolutionRate: 0,
        averageResolutionHours: null,
        byPriority: { LOW: 0, MEDIUM: 0, HIGH: 0 },
      },
    });
  });

  test('aggregates the whole table and rounds only at the contract boundary', async () => {
    const { app, fakes } = createTestApp();
    const created = new Date('2026-01-01T00:00:00.000Z');
    seedTicket(fakes, { priority: 'LOW', createdAt: created, status: 'RESOLVED', resolvedAt: new Date('2026-01-01T01:30:00.000Z') });
    seedTicket(fakes, { priority: 'HIGH', createdAt: created, status: 'RESOLVED', resolvedAt: new Date('2026-01-01T02:10:00.000Z') });
    seedTicket(fakes, { priority: 'MEDIUM', status: 'OPEN' });
    seedTicket(fakes, { priority: 'MEDIUM', status: 'IN_PROGRESS' });
    seedTicket(fakes, { priority: 'MEDIUM', status: 'IN_PROGRESS' });
    seedTicket(fakes, { priority: 'HIGH', status: 'OPEN' });
    seedTicket(fakes, { priority: 'HIGH', status: 'OPEN' });

    const { data } = (await request(app).get('/api/dashboard').set('Cookie', cookieFor(1)).expect(200)).body;
    expect(data).toEqual({
      totalTickets: 7,
      openTickets: 3,
      inProgressTickets: 2,
      resolvedTickets: 2,
      resolutionRate: 28.57,
      averageResolutionHours: 1.83,
      byPriority: { LOW: 1, MEDIUM: 3, HIGH: 3 },
    });
    expect(data.openTickets + data.inProgressTickets + data.resolvedTickets).toBe(data.totalTickets);
  });

  test('reopening removes a ticket from the resolved set', async () => {
    const { app, fakes } = createTestApp();
    seedTicket(fakes, { status: 'IN_PROGRESS' });
    const cookie = cookieFor(1);
    await request(app).patch('/api/tickets/1/status').set('Cookie', cookie).send({ status: 'RESOLVED' }).expect(200);
    expect((await request(app).get('/api/dashboard').set('Cookie', cookie)).body.data).toMatchObject({ resolvedTickets: 1, resolutionRate: 100 });
    await request(app).patch('/api/tickets/1/status').set('Cookie', cookie).send({ status: 'OPEN' }).expect(200);
    expect((await request(app).get('/api/dashboard').set('Cookie', cookie)).body.data).toMatchObject({
      resolvedTickets: 0,
      resolutionRate: 0,
      averageResolutionHours: null,
    });
  });
});
