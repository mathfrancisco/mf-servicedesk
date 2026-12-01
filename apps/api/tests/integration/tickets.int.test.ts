import { describe, expect, test } from 'vitest';
import { makeClient, makeTicket, startScenario, ticketBody, useIntegrationDatabase } from './support/harness.js';

const db = useIntegrationDatabase();
const ids = (body: { data: { id: number }[] }) => body.data.map((item) => item.id);

describe('ticket creation against MySQL', () => {
  test('TC-009 creates a ticket for an active client; author comes from the session, status is OPEN, priority defaults to MEDIUM', async () => {
    const { admin, support, users } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma, { name: 'Cliente Ativo Demo' });

    const bySupport = await support.post('/api/tickets').send(ticketBody(client.id)).expect(201);
    expect(bySupport.body.data).toMatchObject({
      title: 'Falha na integração da API',
      description: 'A integração apresenta timeout.',
      clientId: client.id,
      createdBy: users.support.id,
      priority: 'MEDIUM',
      status: 'OPEN',
      resolvedAt: null,
      client: { id: client.id, name: 'Cliente Ativo Demo' },
      author: { id: users.support.id, name: users.support.name },
    });
    const byAdmin = await admin.post('/api/tickets').send(ticketBody(client.id, { priority: 'HIGH' })).expect(201);
    expect(byAdmin.body.data).toMatchObject({ createdBy: users.admin.id, priority: 'HIGH', status: 'OPEN' });

    const row = await db.prisma.ticket.findUniqueOrThrow({ where: { id: bySupport.body.data.id } });
    expect(row).toMatchObject({ createdById: users.support.id, status: 'OPEN', priority: 'MEDIUM', resolvedAt: null, clientId: client.id });
    expect(bySupport.body.data.createdAt).toBe(row.createdAt.toISOString());
    expect(bySupport.body.data.createdAt).toMatch(/Z$/);
    expect(row.updatedAt.getTime()).toBe(row.createdAt.getTime());
  });

  test('status, createdBy and any unknown field in the body are rejected with 400 and create no row', async () => {
    const { admin } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    for (const extra of [{ status: 'RESOLVED' }, { createdBy: 2 }, { createdById: 2 }, { author: { id: 2 } }, { resolvedAt: '2026-01-01T00:00:00.000Z' }, { id: 50 }, { createdAt: '2020-01-01T00:00:00.000Z' }, { foo: 'bar' }]) {
      const response = await admin.post('/api/tickets').send(ticketBody(client.id, extra));
      expect(response.status, JSON.stringify(extra)).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await db.prisma.ticket.count()).toBe(0);
  });

  test('TC-010 a missing client is 404 CLIENT_NOT_FOUND and creates no row', async () => {
    const { admin } = await startScenario(db.prisma);
    const response = await admin.post('/api/tickets').send(ticketBody(9999)).expect(404);
    expect(response.body.error.code).toBe('CLIENT_NOT_FOUND');
    expect(await db.prisma.ticket.count()).toBe(0);
  });

  test('TC-011 an inactive client is 409 CLIENT_INACTIVE and creates no row', async () => {
    const { admin } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma, { active: false });
    const response = await admin.post('/api/tickets').send(ticketBody(client.id)).expect(409);
    expect(response.body.error.code).toBe('CLIENT_INACTIVE');
    expect(await db.prisma.ticket.count()).toBe(0);
  });

  test('TC-012 invalid titles, descriptions and client ids are 400 with no row', async () => {
    const { admin } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    const invalid = [
      { title: 'abcd' }, { title: '     ' }, { title: 'x'.repeat(151) }, { title: 42 }, { title: undefined },
      { description: 'curta' }, { description: 'x'.repeat(3001) }, { description: undefined },
      { clientId: 0 }, { clientId: '1' }, { clientId: 1.5 }, { clientId: 2_147_483_648 }, { clientId: undefined },
    ];
    for (const override of invalid) {
      const response = await admin.post('/api/tickets').send({ ...ticketBody(client.id), ...override });
      expect(response.status, JSON.stringify(override)).toBe(400);
    }
    await admin.post('/api/tickets').send([]).expect(400);
    expect(await db.prisma.ticket.count()).toBe(0);
    // boundaries are accepted and persisted whole
    await admin.post('/api/tickets').send({ ...ticketBody(client.id), title: 'x'.repeat(150), description: 'y'.repeat(3000) }).expect(201);
    const row = await db.prisma.ticket.findFirstOrThrow();
    expect([row.title.length, row.description.length]).toEqual([150, 3000]);
  });

  test('TC-013 an invalid priority is 400', async () => {
    const { admin } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    for (const priority of ['URGENT', 'high', '', null, 1]) {
      const response = await admin.post('/api/tickets').send(ticketBody(client.id, { priority }));
      expect(response.status, String(priority)).toBe(400);
    }
    expect(await db.prisma.ticket.count()).toBe(0);
  });

  test('accents, emoji and quotes survive the round trip', async () => {
    const { admin } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma, { name: 'Cliente Ação' });
    const created = await admin.post('/api/tickets').send(ticketBody(client.id, { title: "Impressão não funciona 'aspas' \"duplas\" 🖨️", description: 'Descrição com acentuação: ç ã é ü — e emoji 🚀.' })).expect(201);
    const read = await admin.get(`/api/tickets/${created.body.data.id}`).expect(200);
    expect(read.body.data.title).toBe("Impressão não funciona 'aspas' \"duplas\" 🖨️");
    expect(read.body.data.description).toBe('Descrição com acentuação: ç ã é ü — e emoji 🚀.');
    expect(read.body.data.client.name).toBe('Cliente Ação');
  });
});

describe('ticket editing against MySQL', () => {
  test('PATCH changes title, description and priority only, refreshes updatedAt and keeps status, client and author', async () => {
    const { admin, support, users } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma, { name: 'Cliente Edicao' });
    const original = await makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id, status: 'IN_PROGRESS' });
    const past = new Date('2020-01-01T00:00:00.000Z');
    await db.prisma.ticket.update({ where: { id: original.id }, data: { updatedAt: past } });

    const response = await support.patch(`/api/tickets/${original.id}`).send({ title: 'Novo título do chamado', priority: 'LOW' }).expect(200);
    expect(response.body.data).toMatchObject({ title: 'Novo título do chamado', priority: 'LOW', status: 'IN_PROGRESS', clientId: client.id, createdBy: users.admin.id });
    const row = await db.prisma.ticket.findUniqueOrThrow({ where: { id: original.id } });
    expect(row).toMatchObject({ title: 'Novo título do chamado', description: original.description, priority: 'LOW', status: 'IN_PROGRESS', clientId: client.id, createdById: users.admin.id, resolvedAt: null });
    expect(row.createdAt).toEqual(original.createdAt);
    expect(row.updatedAt.getTime()).toBeGreaterThan(past.getTime());

    await admin.patch(`/api/tickets/${original.id}`).send({ description: 'Descrição atualizada pelo admin.' }).expect(200);
    expect((await db.prisma.ticket.findUniqueOrThrow({ where: { id: original.id } })).description).toBe('Descrição atualizada pelo admin.');
  });

  test('status, clientId, createdBy, resolvedAt and unknown fields cannot be edited; the row stays identical', async () => {
    const { admin, users } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma);
    const other = await makeClient(db.prisma, { name: 'Outro Cliente' });
    const ticket = await makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id });
    for (const body of [
      { status: 'RESOLVED' }, { clientId: other.id }, { createdBy: users.support.id }, { createdById: users.support.id }, { resolvedAt: '2026-01-01T00:00:00.000Z' },
      { title: 'Título válido aqui', status: 'RESOLVED' }, { title: 'Título válido aqui', clientId: other.id }, {}, { title: 'abc' }, { priority: 'URGENT' }, { description: 'curta' }, { foo: 1 },
    ]) {
      const response = await admin.patch(`/api/tickets/${ticket.id}`).send(body);
      expect(response.status, JSON.stringify(body)).toBe(400);
    }
    expect(await db.prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } })).toEqual(ticket);
  });

  test('missing tickets are 404 and malformed ids are 400', async () => {
    const { admin } = await startScenario(db.prisma);
    expect((await admin.get('/api/tickets/9999').expect(404)).body.error.code).toBe('TICKET_NOT_FOUND');
    expect((await admin.patch('/api/tickets/9999').send({ title: 'Título válido aqui' }).expect(404)).body.error.code).toBe('TICKET_NOT_FOUND');
    expect((await admin.patch('/api/tickets/9999/status').send({ status: 'IN_PROGRESS' }).expect(404)).body.error.code).toBe('TICKET_NOT_FOUND');
    for (const id of ['0', 'abc', '2147483648']) expect((await admin.get(`/api/tickets/${id}`)).status, id).toBe(400);
  });
});

describe('ticket listing against MySQL', () => {
  async function seedCatalog() {
    const scenario = await startScenario(db.prisma);
    const a = await makeClient(db.prisma, { name: 'Cliente A' });
    const b = await makeClient(db.prisma, { name: 'Cliente B' });
    const base = Date.UTC(2026, 4, 1, 12, 0, 0);
    let minute = 0;
    const make = (clientId: number, title: string, status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED', priority: 'LOW' | 'MEDIUM' | 'HIGH') => {
      const createdAt = new Date(base + minute++ * 60_000);
      return makeTicket(db.prisma, { clientId, createdById: scenario.users.admin.id, title, status, priority, createdAt, updatedAt: createdAt, resolvedAt: status === 'RESOLVED' ? new Date(createdAt.getTime() + 3_600_000) : null });
    };
    const t = {
      t1: await make(a.id, 'Impressora parada na recepção', 'OPEN', 'HIGH'),
      t2: await make(a.id, 'Impressora sem toner', 'IN_PROGRESS', 'LOW'),
      t3: await make(b.id, 'Impressora lenta', 'OPEN', 'HIGH'),
      t4: await make(a.id, 'Rede instável', 'OPEN', 'HIGH'),
      t5: await make(b.id, 'Rede caiu', 'RESOLVED', 'MEDIUM'),
      t6: await make(a.id, 'Backup falhou', 'RESOLVED', 'HIGH'),
    };
    return { ...scenario, a, b, t };
  }

  test('TC-020 filtering by status returns exactly the matching rows, newest first', async () => {
    const { admin, t } = await seedCatalog();
    expect(ids((await admin.get('/api/tickets?status=OPEN').expect(200)).body)).toEqual([t.t4.id, t.t3.id, t.t1.id]);
    expect(ids((await admin.get('/api/tickets?status=IN_PROGRESS').expect(200)).body)).toEqual([t.t2.id]);
    const resolved = (await admin.get('/api/tickets?status=RESOLVED').expect(200)).body;
    expect(ids(resolved)).toEqual([t.t6.id, t.t5.id]);
    expect(resolved.pagination).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
    expect((await admin.get('/api/tickets?status=CLOSED')).status).toBe(400);
  });

  test('combined filters narrow the result and keep totals in sync', async () => {
    const { admin, a, b, t } = await seedCatalog();
    expect(ids((await admin.get(`/api/tickets?clientId=${a.id}`).expect(200)).body)).toEqual([t.t6.id, t.t4.id, t.t2.id, t.t1.id]);
    expect(ids((await admin.get(`/api/tickets?clientId=${a.id}&status=OPEN`).expect(200)).body)).toEqual([t.t4.id, t.t1.id]);
    expect(ids((await admin.get(`/api/tickets?clientId=${a.id}&status=OPEN&priority=HIGH`).expect(200)).body)).toEqual([t.t4.id, t.t1.id]);
    expect(ids((await admin.get(`/api/tickets?clientId=${b.id}&priority=HIGH`).expect(200)).body)).toEqual([t.t3.id]);
    expect(ids((await admin.get('/api/tickets?priority=HIGH&status=RESOLVED').expect(200)).body)).toEqual([t.t6.id]);
    expect(ids((await admin.get('/api/tickets?search=impressora&status=OPEN').expect(200)).body)).toEqual([t.t3.id, t.t1.id]);
    const triple = (await admin.get(`/api/tickets?search=Rede&clientId=${b.id}&status=RESOLVED&priority=MEDIUM`).expect(200)).body;
    expect(ids(triple)).toEqual([t.t5.id]);
    expect(triple.pagination.total).toBe(1);
    const empty = (await admin.get(`/api/tickets?clientId=${b.id}&status=IN_PROGRESS`).expect(200)).body;
    expect(empty).toEqual({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    expect((await admin.get('/api/tickets?clientId=abc')).status).toBe(400);
    expect((await admin.get('/api/tickets?clientId=0')).status).toBe(400);
    expect((await admin.get('/api/tickets?foo=1')).status).toBe(400);
  });

  test('numeric search matches the exact protocol number together with titles containing the text', async () => {
    const { admin, a, users } = await seedCatalog();
    // ids 1-6 exist. A title containing "3" and one containing "13" must also match a search for "3"; id 13 must not match "3".
    const withDigit = await makeTicket(db.prisma, { clientId: a.id, createdById: users.admin.id, title: 'Chamado número 3 duplicado' });
    for (const filler of ['alfa', 'beta', 'gama', 'delta', 'epsilon']) await makeTicket(db.prisma, { clientId: a.id, createdById: users.admin.id, title: `Preenchimento ${filler}` });
    const id13 = await makeTicket(db.prisma, { clientId: a.id, createdById: users.admin.id, title: 'Sem dígito relevante' });
    expect(id13.id).toBe(13);

    const three = ids((await admin.get('/api/tickets?search=3').expect(200)).body);
    expect(three).toContain(3); // exact protocol
    expect(three).toContain(withDigit.id); // title contains "3"
    expect(three).not.toContain(id13.id); // id 13 is not protocol 3 and its title has no "3"
    expect(three).not.toContain(1);

    const thirteen = ids((await admin.get('/api/tickets?search=13').expect(200)).body);
    expect(thirteen).toEqual([13]);
    const none = (await admin.get('/api/tickets?search=99999999999').expect(200)).body; // above int32: title search only, no error
    expect(none.data).toEqual([]);
    expect(ids((await admin.get('/api/tickets?search=%20%203%20').expect(200)).body)).toEqual(three);
    expect(ids((await admin.get(`/api/tickets?search=${withDigit.id}&status=RESOLVED`).expect(200)).body)).not.toContain(withDigit.id);
  });

  test('search for a literal % only returns titles containing %', async () => {
    const { admin, a, users } = await seedCatalog();
    const percent = await makeTicket(db.prisma, { clientId: a.id, createdById: users.admin.id, title: 'Desconto de 50% não aplicado' });
    await makeTicket(db.prisma, { clientId: a.id, createdById: users.admin.id, title: 'Erro em arquivo_final.pdf' });
    const body = (await admin.get('/api/tickets?search=%25').expect(200)).body;
    expect(ids(body)).toEqual([percent.id]);
    expect(body.pagination.total).toBe(1);
    expect(ids((await admin.get('/api/tickets?search=0%25%20n').expect(200)).body)).toEqual([percent.id]);
  });

  test('search for a literal _ only returns titles containing _', async () => {
    const { admin, a, users } = await seedCatalog();
    await makeTicket(db.prisma, { clientId: a.id, createdById: users.admin.id, title: 'Desconto de 50% não aplicado' });
    const underscore = await makeTicket(db.prisma, { clientId: a.id, createdById: users.admin.id, title: 'Erro em arquivo_final.pdf' });
    const body = (await admin.get('/api/tickets?search=_').expect(200)).body;
    expect(ids(body)).toEqual([underscore.id]);
    expect(body.pagination.total).toBe(1);
    expect(ids((await admin.get('/api/tickets?search=o_f').expect(200)).body)).toEqual([underscore.id]);
  });

  test('search for a literal backslash only returns titles containing it', async () => {
    const { admin, a, users } = await seedCatalog();
    const backslash = await makeTicket(db.prisma, { clientId: a.id, createdById: users.admin.id, title: 'Falha ao abrir C:\\Dados' });
    expect(ids((await admin.get('/api/tickets?search=%5C').expect(200)).body)).toEqual([backslash.id]);
    expect(ids((await admin.get('/api/tickets?search=%5CDados').expect(200)).body)).toEqual([backslash.id]);
  });

  test('newest first with id as the tie-breaker; pages never repeat or skip rows when createdAt is shared', async () => {
    const { admin, a, users } = await startScenario(db.prisma).then(async (scenario) => ({ ...scenario, a: await makeClient(db.prisma, { name: 'Cliente Empate' }) }));
    const shared = new Date('2026-06-01T10:00:00.000Z');
    const older = new Date('2026-05-01T10:00:00.000Z');
    const newer = new Date('2026-07-01T10:00:00.000Z');
    const row = (createdAt: Date, index: number) => ({ clientId: a.id, createdById: users.admin.id, title: `Chamado empate ${index}`, description: 'Descrição suficientemente longa.', createdAt, updatedAt: createdAt });
    await db.prisma.ticket.createMany({ data: [row(older, 1), ...Array.from({ length: 23 }, (_, index) => row(shared, index + 2)), row(newer, 99), row(older, 100)] });

    const all = await db.prisma.ticket.findMany();
    const expected = [...all].sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime() || y.id - x.id).map((ticket) => ticket.id);
    expect(expected).toHaveLength(26);

    const seen: number[] = [];
    for (let page = 1; page <= 5; page += 1) {
      const body = (await admin.get(`/api/tickets?page=${page}&limit=6`).expect(200)).body;
      expect(body.pagination).toEqual({ page, limit: 6, total: 26, totalPages: 5 });
      seen.push(...ids(body));
    }
    expect(seen).toEqual(expected);
    expect(new Set(seen).size).toBe(26);
    const oneBigPage = ids((await admin.get('/api/tickets?limit=100').expect(200)).body);
    expect(oneBigPage).toEqual(expected);
  });

  test('list items expose client and author summaries only', async () => {
    const { admin, t, users, a } = await seedCatalog();
    const body = (await admin.get('/api/tickets?limit=1').expect(200)).body;
    expect(body.data[0]).toEqual({
      id: t.t6.id,
      title: t.t6.title,
      description: t.t6.description,
      clientId: a.id,
      createdBy: users.admin.id,
      priority: 'HIGH',
      status: 'RESOLVED',
      createdAt: t.t6.createdAt.toISOString(),
      updatedAt: t.t6.updatedAt.toISOString(),
      resolvedAt: t.t6.resolvedAt!.toISOString(),
      client: { id: a.id, name: 'Cliente A' },
      author: { id: users.admin.id, name: users.admin.name },
    });
  });
});
