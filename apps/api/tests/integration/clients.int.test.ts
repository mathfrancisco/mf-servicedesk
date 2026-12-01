import { describe, expect, test } from 'vitest';
import { makeClient, makeTicket, startScenario, ticketBody, useIntegrationDatabase } from './support/harness.js';

const db = useIntegrationDatabase();

describe('clients against MySQL', () => {
  test('TC-006 ADMIN creates a valid client: 201, defaults and persisted row', async () => {
    const { admin } = await startScenario(db.prisma);
    const response = await admin.post('/api/clients').send({ name: '  Empresa Demo Ltda  ', company: 'Demo SA', email: 'contato@example.com', phone: '11 99999-0000' }).expect(201);
    expect(response.body.data).toMatchObject({ name: 'Empresa Demo Ltda', company: 'Demo SA', email: 'contato@example.com', phone: '11 99999-0000', active: true });
    expect(typeof response.body.data.id).toBe('number');

    const row = await db.prisma.client.findUniqueOrThrow({ where: { id: response.body.data.id } });
    expect(row).toMatchObject({ name: 'Empresa Demo Ltda', active: true });
    expect(response.body.data.createdAt).toBe(row.createdAt.toISOString());
  });

  test('optional fields default to null when omitted or sent empty', async () => {
    const { admin } = await startScenario(db.prisma);
    const minimal = await admin.post('/api/clients').send({ name: 'Cliente Minimo' }).expect(201);
    expect(minimal.body.data).toMatchObject({ company: null, email: null, phone: null });
    const blanks = await admin.post('/api/clients').send({ name: 'Cliente Vazio', company: '', email: '   ', phone: '' }).expect(201);
    expect(blanks.body.data).toMatchObject({ company: null, email: null, phone: null });
  });

  test('TC-007 and validation: missing name, short name, bad e-mail, long phone and unknown fields are 400 with no row', async () => {
    const { admin } = await startScenario(db.prisma);
    for (const body of [
      {}, { name: '' }, { name: '  ab ' }, { name: 'x'.repeat(121) }, { name: 'Cliente Ok', email: 'not-an-email' },
      { name: 'Cliente Ok', phone: '1'.repeat(21) }, { name: 'Cliente Ok', company: 'c'.repeat(151) },
      { name: 'Cliente Ok', active: false }, { name: 'Cliente Ok', id: 99 },
    ]) {
      const response = await admin.post('/api/clients').send(body);
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await db.prisma.client.count()).toBe(0);
  });

  test('TC-005 SUPPORT can read clients but gets 403 on create and update, leaving the row untouched', async () => {
    const { support } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma, { name: 'Cliente Original' });
    await support.get('/api/clients').expect(200);
    await support.get(`/api/clients/${client.id}`).expect(200);

    expect((await support.post('/api/clients').send({ name: 'Cliente Novo' }).expect(403)).body.error.code).toBe('FORBIDDEN');
    await support.patch(`/api/clients/${client.id}`).send({ name: 'Nome Alterado', active: false }).expect(403);

    expect(await db.prisma.client.count()).toBe(1);
    expect(await db.prisma.client.findUniqueOrThrow({ where: { id: client.id } })).toEqual(client);
  });

  test('GET and PATCH of a missing client are 404; invalid ids are 400', async () => {
    const { admin } = await startScenario(db.prisma);
    expect((await admin.get('/api/clients/9999').expect(404)).body.error.code).toBe('CLIENT_NOT_FOUND');
    expect((await admin.patch('/api/clients/9999').send({ name: 'Qualquer Nome' }).expect(404)).body.error.code).toBe('CLIENT_NOT_FOUND');
    for (const id of ['0', 'abc', '-1', '2147483648', '1.5']) {
      expect((await admin.get(`/api/clients/${id}`)).status, id).toBe(400);
    }
  });

  test('update changes fields, clears optional ones with null or empty string, and refreshes updatedAt', async () => {
    const { admin } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma, { name: 'Cliente Antigo', company: 'Empresa Antiga', email: 'antigo@example.com', phone: '1234' });
    const past = new Date('2020-01-01T00:00:00.000Z');
    await db.prisma.client.update({ where: { id: client.id }, data: { updatedAt: past } });

    const renamed = await admin.patch(`/api/clients/${client.id}`).send({ name: ' Cliente Novo ' }).expect(200);
    expect(renamed.body.data).toMatchObject({ name: 'Cliente Novo', company: 'Empresa Antiga', email: 'antigo@example.com', phone: '1234' });
    expect(new Date(renamed.body.data.updatedAt).getTime()).toBeGreaterThan(past.getTime());
    expect(renamed.body.data.createdAt).toBe(client.createdAt.toISOString());

    const cleared = await admin.patch(`/api/clients/${client.id}`).send({ company: '', email: null, phone: '   ' }).expect(200);
    expect(cleared.body.data).toMatchObject({ name: 'Cliente Novo', company: null, email: null, phone: null });
    expect(await db.prisma.client.findUniqueOrThrow({ where: { id: client.id } })).toMatchObject({ company: null, email: null, phone: null });

    await admin.patch(`/api/clients/${client.id}`).send({}).expect(400);
    await admin.patch(`/api/clients/${client.id}`).send({ name: 'ab' }).expect(400);
    await admin.patch(`/api/clients/${client.id}`).send({ email: 'bad' }).expect(400);
    await admin.patch(`/api/clients/${client.id}`).send({ createdAt: '2020-01-01T00:00:00.000Z' }).expect(400);
  });

  test('TC-008 deactivating keeps tickets unchanged, blocks new tickets (409), and reactivating allows them again', async () => {
    const { admin, users } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma, { name: 'Cliente Historico' });
    const open = await makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id, title: 'Chamado aberto antigo' });
    const progress = await makeTicket(db.prisma, { clientId: client.id, createdById: users.support.id, status: 'IN_PROGRESS', priority: 'HIGH' });
    const before = await db.prisma.ticket.findMany({ orderBy: { id: 'asc' } });

    const deactivated = await admin.patch(`/api/clients/${client.id}`).send({ active: false }).expect(200);
    expect(deactivated.body.data.active).toBe(false);
    expect(await db.prisma.ticket.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
    expect(await db.prisma.ticket.count({ where: { clientId: client.id } })).toBe(2);
    expect((await admin.get(`/api/tickets/${open.id}`).expect(200)).body.data.client).toEqual({ id: client.id, name: 'Cliente Historico' });
    expect((await admin.get(`/api/tickets?clientId=${client.id}`).expect(200)).body.pagination.total).toBe(2);

    const blocked = await admin.post('/api/tickets').send(ticketBody(client.id)).expect(409);
    expect(blocked.body.error.code).toBe('CLIENT_INACTIVE');
    expect(await db.prisma.ticket.count()).toBe(2);

    const reactivated = await admin.patch(`/api/clients/${client.id}`).send({ active: true }).expect(200);
    expect(reactivated.body.data.active).toBe(true);
    await admin.post('/api/tickets').send(ticketBody(client.id)).expect(201);
    expect(await db.prisma.ticket.count()).toBe(3);
    expect(progress.status).toBe('IN_PROGRESS');
  });

  test('combined search and active filters, including active=false, ordered by name then id', async () => {
    const { admin } = await startScenario(db.prisma);
    const made = {
      bravo: await makeClient(db.prisma, { name: 'bravo Comercio' }),
      alpha: await makeClient(db.prisma, { name: 'Alpha Comercio' }),
      deltaB: await makeClient(db.prisma, { name: 'Delta Comercio' }),
      deltaA: await makeClient(db.prisma, { name: 'Delta Comercio' }),
      alphaOff: await makeClient(db.prisma, { name: 'Alpha Servicos', active: false }),
      charlieOff: await makeClient(db.prisma, { name: 'Charlie Comercio', active: false }),
      other: await makeClient(db.prisma, { name: 'Zeta Industria' }),
    };
    const names = (body: { data: { id: number }[] }) => body.data.map((item) => item.id);

    const all = (await admin.get('/api/clients').expect(200)).body;
    // utf8mb4_unicode_ci: case-insensitive collation, so "bravo" sorts between Alpha and Charlie; equal names fall back to id.
    expect(names(all)).toEqual([made.alpha.id, made.alphaOff.id, made.bravo.id, made.charlieOff.id, made.deltaB.id, made.deltaA.id, made.other.id]);

    expect(names((await admin.get('/api/clients?active=false').expect(200)).body)).toEqual([made.alphaOff.id, made.charlieOff.id]);
    expect(names((await admin.get('/api/clients?active=true').expect(200)).body)).toEqual([made.alpha.id, made.bravo.id, made.deltaB.id, made.deltaA.id, made.other.id]);
    expect(names((await admin.get('/api/clients?search=comercio').expect(200)).body)).toEqual([made.alpha.id, made.bravo.id, made.charlieOff.id, made.deltaB.id, made.deltaA.id]);
    expect(names((await admin.get('/api/clients?search=comercio&active=false').expect(200)).body)).toEqual([made.charlieOff.id]);
    expect(names((await admin.get('/api/clients?search=ALPHA&active=false').expect(200)).body)).toEqual([made.alphaOff.id]);
    expect(names((await admin.get('/api/clients?search=%20%20').expect(200)).body)).toHaveLength(7); // blank search is ignored
    const none = (await admin.get('/api/clients?search=inexistente').expect(200)).body;
    expect(none).toEqual({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });

    for (const query of ['active=maybe', 'page=0', 'limit=0', 'limit=101', 'page=abc', 'foo=bar', `search=${'a'.repeat(121)}`]) {
      expect((await admin.get(`/api/clients?${query}`)).status, query).toBe(400);
    }
  });

  test('pagination totals are consistent and pages neither repeat nor skip rows', async () => {
    const { admin } = await startScenario(db.prisma);
    for (let index = 1; index <= 25; index += 1) await makeClient(db.prisma, { name: `Cliente ${String(index).padStart(2, '0')}` });

    const seen: number[] = [];
    for (const [page, expectedCount] of [[1, 10], [2, 10], [3, 5], [4, 0]] as const) {
      const body = (await admin.get(`/api/clients?page=${page}&limit=10`).expect(200)).body;
      expect(body.pagination).toEqual({ page, limit: 10, total: 25, totalPages: 3 });
      expect(body.data).toHaveLength(expectedCount);
      seen.push(...body.data.map((item: { id: number }) => item.id));
    }
    expect(new Set(seen).size).toBe(25);
    expect(seen).toEqual([...seen].sort((a, b) => a - b)); // names were created in ascending order
    expect((await admin.get('/api/clients?limit=100').expect(200)).body.pagination.totalPages).toBe(1);
    expect((await admin.get('/api/clients').expect(200)).body.pagination).toMatchObject({ page: 1, limit: 20, totalPages: 2 });
  });

  async function seedWildcardClients() {
    const scenario = await startScenario(db.prisma);
    const percent = await makeClient(db.prisma, { name: 'Oferta 100% Garantida' });
    const underscore = await makeClient(db.prisma, { name: 'Loja_Central Demo' });
    await makeClient(db.prisma, { name: 'Loja Central Demo' });
    await makeClient(db.prisma, { name: 'Comercio Simples' });
    return { ...scenario, percent, underscore };
  }
  const nameList = (body: { data: { name: string }[] }) => body.data.map((item) => item.name);

  test('search for a literal % only returns names containing %', async () => {
    const { admin, percent } = await seedWildcardClients();
    const body = (await admin.get('/api/clients?search=%25').expect(200)).body;
    expect(nameList(body)).toEqual([percent.name]);
    expect(body.pagination.total).toBe(1);
    expect(nameList((await admin.get('/api/clients?search=0%25%20G').expect(200)).body)).toEqual([percent.name]);
  });

  test('search for a literal _ only returns names containing _', async () => {
    const { admin, underscore } = await seedWildcardClients();
    const body = (await admin.get('/api/clients?search=_').expect(200)).body;
    expect(nameList(body)).toEqual([underscore.name]);
    expect(body.pagination.total).toBe(1);
    expect(nameList((await admin.get('/api/clients?search=a_C').expect(200)).body)).toEqual([underscore.name]);
  });

  test('search for a literal backslash only returns names containing it', async () => {
    const { admin } = await seedWildcardClients();
    const backslash = await makeClient(db.prisma, { name: 'Pasta C:\\Dados' });
    const body = (await admin.get('/api/clients?search=%5C').expect(200)).body;
    expect(nameList(body)).toEqual([backslash.name]);
    expect(nameList((await admin.get('/api/clients?search=%5CDados').expect(200)).body)).toEqual([backslash.name]);
  });
});
