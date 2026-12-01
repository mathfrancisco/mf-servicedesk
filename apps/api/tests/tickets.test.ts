import request from 'supertest';
import { describe, expect, test } from 'vitest';
import { cookieFor, createTestApp, seedClient, seedTicket } from './support/fakes.js';

const adminCookie = cookieFor(1);
const supportCookie = cookieFor(2);
const validTicket = { title: 'Falha na integração', description: 'A integração apresenta timeout.', clientId: 1 };

describe('tickets API: create and read', () => {
  test('requires a session for every route', async () => {
    const { app } = createTestApp();
    await request(app).get('/api/tickets').expect(401);
    await request(app).get('/api/tickets/1').expect(401);
    await request(app).post('/api/tickets').send(validTicket).expect(401);
    await request(app).patch('/api/tickets/1').send({ title: 'Novo título' }).expect(401);
    await request(app).patch('/api/tickets/1/status').send({ status: 'IN_PROGRESS' }).expect(401);
  });

  test('creates with server-assigned status, author and default priority, in the full ticket shape', async () => {
    const { app, fakes } = createTestApp();
    seedClient(fakes, { name: 'ACME' });
    const response = await request(app).post('/api/tickets').set('Cookie', supportCookie).send({ ...validTicket, title: '  Falha na integração  ' }).expect(201);

    expect(response.body.data).toEqual({
      id: 1,
      title: 'Falha na integração',
      description: 'A integração apresenta timeout.',
      clientId: 1,
      createdBy: 2,
      priority: 'MEDIUM',
      status: 'OPEN',
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
      resolvedAt: null,
      client: { id: 1, name: 'ACME' },
      author: { id: 2, name: 'Suporte Demo' },
    });
  });

  test('returns CLIENT_NOT_FOUND 404 and CLIENT_INACTIVE 409 when creating', async () => {
    const { app, fakes } = createTestApp();
    seedClient(fakes, { active: false });
    const inactive = await request(app).post('/api/tickets').set('Cookie', adminCookie).send(validTicket).expect(409);
    expect(inactive.body.error).toMatchObject({ code: 'CLIENT_INACTIVE' });
    const missing = await request(app).post('/api/tickets').set('Cookie', adminCookie).send({ ...validTicket, clientId: 99 }).expect(404);
    expect(missing.body.error).toMatchObject({ code: 'CLIENT_NOT_FOUND' });
    expect(fakes.tickets).toHaveLength(0);
  });

  test('rejects invalid creation bodies', async () => {
    const { app, fakes } = createTestApp();
    seedClient(fakes);
    const invalid = [
      {},
      { ...validTicket, title: 'abc' },
      { ...validTicket, title: '     a     ' },
      { ...validTicket, title: 'x'.repeat(151) },
      { ...validTicket, description: 'curta' },
      { ...validTicket, description: ' '.repeat(5) + 'curta' + ' '.repeat(5) },
      { ...validTicket, description: 'x'.repeat(3001) },
      { ...validTicket, clientId: '1' },
      { ...validTicket, clientId: 0 },
      { ...validTicket, clientId: 2147483648 },
      { ...validTicket, priority: 'URGENT' },
      { ...validTicket, status: 'RESOLVED' },
      { ...validTicket, createdBy: 2 },
    ];
    for (const body of invalid) {
      const response = await request(app).post('/api/tickets').set('Cookie', adminCookie).send(body).expect(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(fakes.tickets).toHaveLength(0);
  });

  test('gets a ticket, 404 when missing and 400 for bad ids', async () => {
    const { app, fakes } = createTestApp();
    seedTicket(fakes);
    const found = await request(app).get('/api/tickets/1').set('Cookie', supportCookie).expect(200);
    expect(found.body.data).toMatchObject({ id: 1, createdBy: 1, client: { id: 1 }, author: { id: 1, name: 'Admin Demo' } });
    expect(found.body.data).not.toHaveProperty('createdById');
    expect(Object.keys(found.body.data.author)).toEqual(['id', 'name']);
    const missing = await request(app).get('/api/tickets/99').set('Cookie', supportCookie).expect(404);
    expect(missing.body.error).toMatchObject({ code: 'TICKET_NOT_FOUND' });
    for (const id of ['0', '-3', 'abc', '2147483648']) {
      await request(app).get(`/api/tickets/${id}`).set('Cookie', supportCookie).expect(400);
    }
  });
});

describe('tickets API: list', () => {
  test('orders by createdAt DESC then id DESC and paginates', async () => {
    const { app, fakes } = createTestApp();
    const sameInstant = new Date(Date.UTC(2026, 5, 1));
    seedTicket(fakes, { createdAt: sameInstant });
    seedTicket(fakes, { createdAt: sameInstant });
    seedTicket(fakes, { createdAt: new Date(Date.UTC(2026, 6, 1)) });

    const first = await request(app).get('/api/tickets?limit=2').set('Cookie', adminCookie).expect(200);
    expect(first.body.data.map((ticket: { id: number }) => ticket.id)).toEqual([3, 2]);
    expect(first.body.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
    const second = await request(app).get('/api/tickets?limit=2&page=2').set('Cookie', adminCookie).expect(200);
    expect(second.body.data.map((ticket: { id: number }) => ticket.id)).toEqual([1]);
  });

  test('combines filters with AND and supports title or numeric id search', async () => {
    const { app, fakes } = createTestApp();
    const other = seedClient(fakes, { name: 'Outro' });
    seedClient(fakes, { name: 'Primeiro' });
    seedTicket(fakes, { title: 'Erro 12 no login', clientId: 2, priority: 'HIGH' });
    seedTicket(fakes, { title: 'Erro no login', clientId: other.id, priority: 'LOW', status: 'IN_PROGRESS' });
    seedTicket(fakes, { title: 'Impressora', clientId: 2, priority: 'HIGH', status: 'RESOLVED' });
    const ids = async (query: string) =>
      (await request(app).get(`/api/tickets?${query}`).set('Cookie', adminCookie).expect(200)).body.data.map((ticket: { id: number }) => ticket.id);

    expect(await ids('priority=HIGH')).toEqual([3, 1]);
    expect(await ids('priority=HIGH&status=OPEN')).toEqual([1]);
    expect(await ids('clientId=1')).toEqual([2]);
    expect(await ids('search=login')).toEqual([2, 1]);
    expect(await ids('search=login&status=OPEN')).toEqual([1]);
    expect(await ids('search=3')).toEqual([3]);
    expect(await ids('search=12')).toEqual([1]);
    expect(await ids('search=3&priority=LOW')).toEqual([]);
    expect(await ids('search=99999999999')).toEqual([]);
  });

  test('rejects invalid query strings and uses default pagination', async () => {
    const { app } = createTestApp();
    for (const query of ['status=DONE', 'priority=URGENT', 'clientId=0', 'clientId=abc', 'limit=101', 'page=0', 'foo=bar']) {
      await request(app).get(`/api/tickets?${query}`).set('Cookie', adminCookie).expect(400);
    }
    const empty = await request(app).get('/api/tickets').set('Cookie', adminCookie).expect(200);
    expect(empty.body).toEqual({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  });
});

describe('tickets API: update', () => {
  test('changes only title, description and priority', async () => {
    const { app, fakes } = createTestApp();
    seedTicket(fakes, { status: 'IN_PROGRESS' });
    const response = await request(app)
      .patch('/api/tickets/1')
      .set('Cookie', supportCookie)
      .send({ title: '  Título atualizado ', priority: 'HIGH' })
      .expect(200);
    expect(response.body.data).toMatchObject({ title: 'Título atualizado', priority: 'HIGH', status: 'IN_PROGRESS', clientId: 1, createdBy: 1 });
  });

  test('rejects empty bodies, unknown or protected fields, invalid values and missing tickets', async () => {
    const { app, fakes } = createTestApp();
    seedTicket(fakes);
    for (const body of [{}, { status: 'RESOLVED' }, { clientId: 2 }, { createdBy: 2 }, { title: 'abc' }, { description: 'curta' }, { priority: 'NOPE' }]) {
      await request(app).patch('/api/tickets/1').set('Cookie', adminCookie).send(body).expect(400);
    }
    await request(app).patch('/api/tickets/abc').set('Cookie', adminCookie).send({ title: 'Novo título' }).expect(400);
    const missing = await request(app).patch('/api/tickets/9').set('Cookie', adminCookie).send({ title: 'Novo título' }).expect(404);
    expect(missing.body.error.code).toBe('TICKET_NOT_FOUND');
  });
});

describe('tickets API: status transitions', () => {
  const allowed = [
    ['OPEN', 'IN_PROGRESS'],
    ['IN_PROGRESS', 'OPEN'],
    ['IN_PROGRESS', 'RESOLVED'],
    ['RESOLVED', 'OPEN'],
  ] as const;
  const statuses = ['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const;

  for (const [from, to] of allowed) {
    test(`${from} -> ${to} is accepted`, async () => {
      const { app, fakes } = createTestApp({ now: () => new Date('2026-03-01T10:00:00.000Z') });
      seedTicket(fakes, { status: from, resolvedAt: from === 'RESOLVED' ? new Date('2026-02-01T00:00:00.000Z') : null });
      const response = await request(app).patch('/api/tickets/1/status').set('Cookie', supportCookie).send({ status: to }).expect(200);
      expect(response.body.data.status).toBe(to);
      expect(response.body.data.resolvedAt).toBe(to === 'RESOLVED' ? '2026-03-01T10:00:00.000Z' : null);
    });
  }

  for (const from of statuses) {
    for (const to of statuses) {
      if (allowed.some(([a, b]) => a === from && b === to)) continue;
      test(`${from} -> ${to} is rejected with INVALID_STATUS_TRANSITION and changes nothing`, async () => {
        const { app, fakes } = createTestApp();
        const resolvedAt = from === 'RESOLVED' ? new Date('2026-02-01T00:00:00.000Z') : null;
        seedTicket(fakes, { status: from, resolvedAt });
        const response = await request(app).patch('/api/tickets/1/status').set('Cookie', adminCookie).send({ status: to }).expect(409);
        expect(response.body.error).toMatchObject({ code: 'INVALID_STATUS_TRANSITION', message: 'Transição de status não permitida.' });
        expect(fakes.tickets[0]).toMatchObject({ status: from, resolvedAt });
      });
    }
  }

  test('reopening clears resolvedAt through the whole lifecycle', async () => {
    const { app, fakes } = createTestApp();
    seedTicket(fakes);
    const move = (status: string) => request(app).patch('/api/tickets/1/status').set('Cookie', adminCookie).send({ status });
    expect((await move('IN_PROGRESS').expect(200)).body.data.resolvedAt).toBeNull();
    expect((await move('RESOLVED').expect(200)).body.data.resolvedAt).toEqual(expect.any(String));
    expect((await move('OPEN').expect(200)).body.data.resolvedAt).toBeNull();
    expect(fakes.tickets[0]!.resolvedAt).toBeNull();
  });

  test('returns STATUS_CONFLICT without overwriting when another request wins the race', async () => {
    const { app, fakes } = createTestApp();
    seedTicket(fakes, { status: 'IN_PROGRESS' });
    fakes.state.beforeTransition = (ticket) => {
      ticket.status = 'OPEN';
    };
    const response = await request(app).patch('/api/tickets/1/status').set('Cookie', adminCookie).send({ status: 'RESOLVED' }).expect(409);
    expect(response.body.error).toMatchObject({ code: 'STATUS_CONFLICT' });
    expect(fakes.tickets[0]).toMatchObject({ status: 'OPEN', resolvedAt: null });
  });

  test('tickets of inactive clients can still change status', async () => {
    const { app, fakes } = createTestApp();
    seedClient(fakes, { active: false });
    seedTicket(fakes);
    await request(app).patch('/api/tickets/1/status').set('Cookie', adminCookie).send({ status: 'IN_PROGRESS' }).expect(200);
  });

  test('validates the status body, the id and existence', async () => {
    const { app, fakes } = createTestApp();
    seedTicket(fakes);
    for (const body of [{}, { status: 'DONE' }, { status: 'OPEN', extra: 1 }, { status: 1 }]) {
      await request(app).patch('/api/tickets/1/status').set('Cookie', adminCookie).send(body).expect(400);
    }
    await request(app).patch('/api/tickets/0/status').set('Cookie', adminCookie).send({ status: 'OPEN' }).expect(400);
    const missing = await request(app).patch('/api/tickets/9/status').set('Cookie', adminCookie).send({ status: 'IN_PROGRESS' }).expect(404);
    expect(missing.body.error.code).toBe('TICKET_NOT_FOUND');
  });

  test('has no delete routes', async () => {
    const { app, fakes } = createTestApp();
    seedTicket(fakes);
    await request(app).delete('/api/tickets/1').set('Cookie', adminCookie).expect(404);
    await request(app).delete('/api/clients/1').set('Cookie', adminCookie).expect(404);
  });
});
