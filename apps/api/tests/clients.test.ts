import request from 'supertest';
import { describe, expect, test } from 'vitest';
import { cookieFor, createTestApp, seedClient } from './support/fakes.js';

const adminCookie = cookieFor(1);
const supportCookie = cookieFor(2);

describe('clients API', () => {
  test('requires a session for every route', async () => {
    const { app } = createTestApp();
    await request(app).get('/api/clients').expect(401);
    await request(app).get('/api/clients/1').expect(401);
    await request(app).post('/api/clients').send({ name: 'Novo Cliente' }).expect(401);
    await request(app).patch('/api/clients/1').send({ active: false }).expect(401);
  });

  test('ADMIN creates a client with trimmed text, empty optionals as null', async () => {
    const { app } = createTestApp();
    const response = await request(app)
      .post('/api/clients')
      .set('Cookie', adminCookie)
      .send({ name: '  Maria Silva  ', company: '   ', email: ' maria@example.com ', phone: null })
      .expect(201);

    expect(response.body.data).toMatchObject({ id: 1, name: 'Maria Silva', company: null, email: 'maria@example.com', phone: null, active: true });
    expect(Object.keys(response.body.data).sort()).toEqual(['active', 'company', 'createdAt', 'email', 'id', 'name', 'phone', 'updatedAt']);
    expect(new Date(response.body.data.createdAt).toISOString()).toBe(response.body.data.createdAt);
  });

  test('SUPPORT gets 403 on mutations before the body is validated, but can read', async () => {
    const { app, fakes } = createTestApp();
    seedClient(fakes);
    const forbidden = await request(app).post('/api/clients').set('Cookie', supportCookie).send({ unknown: true }).expect(403);
    expect(forbidden.body.error).toMatchObject({ code: 'FORBIDDEN' });
    await request(app).patch('/api/clients/1').set('Cookie', supportCookie).send({}).expect(403);
    await request(app).get('/api/clients').set('Cookie', supportCookie).expect(200);
    await request(app).get('/api/clients/1').set('Cookie', supportCookie).expect(200);
  });

  test('rejects invalid bodies with VALIDATION_ERROR and a requestId', async () => {
    const { app } = createTestApp();
    const invalid = [
      {},
      { name: 'ab' },
      { name: 'x'.repeat(121) },
      { name: 'Valid Name', email: 'not-an-email' },
      { name: 'Valid Name', phone: '1'.repeat(21) },
      { name: 'Valid Name', company: 'c'.repeat(151) },
      { name: 'Valid Name', active: false },
      { name: 'Valid Name', extra: 1 },
    ];
    for (const body of invalid) {
      const response = await request(app).post('/api/clients').set('Cookie', adminCookie).send(body).expect(400);
      expect(response.body.error).toMatchObject({ code: 'VALIDATION_ERROR', message: 'Dados de entrada inválidos.' });
      expect(response.body.error.requestId).toEqual(response.headers['x-request-id']);
    }
  });

  test('PATCH updates fields, clears optionals with null and toggles active', async () => {
    const { app, fakes } = createTestApp();
    seedClient(fakes, { company: 'ACME', email: 'a@example.com' });

    const cleared = await request(app).patch('/api/clients/1').set('Cookie', adminCookie).send({ company: null, email: '' }).expect(200);
    expect(cleared.body.data).toMatchObject({ company: null, email: null, active: true });

    const inactive = await request(app).patch('/api/clients/1').set('Cookie', adminCookie).send({ active: false, name: 'Outro Nome' }).expect(200);
    expect(inactive.body.data).toMatchObject({ active: false, name: 'Outro Nome' });
  });

  test('PATCH rejects empty bodies, unknown fields, bad ids and missing clients', async () => {
    const { app, fakes } = createTestApp();
    seedClient(fakes);
    await request(app).patch('/api/clients/1').set('Cookie', adminCookie).send({}).expect(400);
    await request(app).patch('/api/clients/1').set('Cookie', adminCookie).send({ id: 9 }).expect(400);
    await request(app).patch('/api/clients/1').set('Cookie', adminCookie).send({ active: 'false' }).expect(400);
    for (const id of ['0', '-1', 'abc', '1.5', '2147483648', '99999999999999999999']) {
      await request(app).patch(`/api/clients/${id}`).set('Cookie', adminCookie).send({ active: false }).expect(400);
      await request(app).get(`/api/clients/${id}`).set('Cookie', adminCookie).expect(400);
    }
    const missing = await request(app).patch('/api/clients/99').set('Cookie', adminCookie).send({ active: false }).expect(404);
    expect(missing.body.error).toMatchObject({ code: 'CLIENT_NOT_FOUND' });
    await request(app).get('/api/clients/99').set('Cookie', adminCookie).expect(404);
  });

  test('lists ordered by name then id with pagination metadata', async () => {
    const { app, fakes } = createTestApp();
    seedClient(fakes, { name: 'Bruno' });
    seedClient(fakes, { name: 'Ana' });
    seedClient(fakes, { name: 'Ana' });

    const first = await request(app).get('/api/clients?limit=2').set('Cookie', supportCookie).expect(200);
    expect(first.body.data.map((client: { id: number }) => client.id)).toEqual([2, 3]);
    expect(first.body.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });

    const second = await request(app).get('/api/clients?limit=2&page=2').set('Cookie', supportCookie).expect(200);
    expect(second.body.data.map((client: { id: number }) => client.id)).toEqual([1]);
  });

  test('uses default pagination and totalPages 0 when empty', async () => {
    const { app } = createTestApp();
    const response = await request(app).get('/api/clients').set('Cookie', adminCookie).expect(200);
    expect(response.body).toEqual({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  });

  test('filters by search and parses active=true|false literally', async () => {
    const { app, fakes } = createTestApp();
    seedClient(fakes, { name: 'Alpha Ltda', active: true });
    seedClient(fakes, { name: 'Alphabet Inc', active: false });
    seedClient(fakes, { name: 'Beta SA', active: false });
    const ids = async (query: string) =>
      (await request(app).get(`/api/clients?${query}`).set('Cookie', adminCookie).expect(200)).body.data.map((client: { id: number }) => client.id);

    expect(await ids('active=false')).toEqual([2, 3]);
    expect(await ids('active=true')).toEqual([1]);
    expect(await ids('search=alpha')).toEqual([1, 2]);
    expect(await ids('search=alpha&active=false')).toEqual([2]);
    expect(await ids('search=%20%20')).toEqual([1, 2, 3]);
  });

  test('rejects invalid query strings', async () => {
    const { app } = createTestApp();
    for (const query of ['active=yes', 'active=1', 'page=0', 'page=abc', 'limit=0', 'limit=101', 'limit=-1', 'unknown=1', 'page=1&page=2']) {
      await request(app).get(`/api/clients?${query}`).set('Cookie', adminCookie).expect(400);
    }
    await request(app).get('/api/clients?limit=100').set('Cookie', adminCookie).expect(200);
  });
});
