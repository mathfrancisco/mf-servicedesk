import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, test } from 'vitest';
import { sessionCookieName } from '../../src/modules/auth/auth.middleware.js';
import { authConfig, buildApp, collectStrings, fixturePassword, login, makeClient, makeTicket, seedUsers, startScenario, useIntegrationDatabase } from './support/harness.js';

const db = useIntegrationDatabase();

const forgedCookie = (sub: string, options: jwt.SignOptions = {}) =>
  `${sessionCookieName}=${jwt.sign({ sub }, authConfig.jwtSecret, { algorithm: 'HS256', ...options })}`;

describe('auth against MySQL', () => {
  test('TC-001 valid login returns 200, the public user and an HttpOnly SameSite=Strict cookie', async () => {
    const { admin } = await seedUsers(db.prisma);
    const response = await request(buildApp(db.prisma))
      .post('/api/auth/login')
      .set('Origin', authConfig.appOrigin!)
      .send({ email: 'ADMIN@Example.com ', password: fixturePassword })
      .expect(200);

    expect(response.body).toEqual({ data: { id: admin.id, name: admin.name, email: admin.email, role: 'ADMIN' } });
    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toContain(`${sessionCookieName}=`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/');
  });

  test('TC-001 a valid session reaches the dashboard and /me', async () => {
    const { admin, users } = await startScenario(db.prisma);
    await admin.get('/api/dashboard').expect(200);
    const me = await admin.get('/api/auth/me').expect(200);
    expect(me.body).toEqual({ data: { id: users.admin.id, name: users.admin.name, email: users.admin.email, role: 'ADMIN' } });
  });

  test('TC-002 wrong password and unknown e-mail give the same generic 401', async () => {
    await seedUsers(db.prisma);
    const app = buildApp(db.prisma);
    const wrong = await request(app).post('/api/auth/login').send({ email: 'admin@example.com', password: 'not-the-password' }).expect(401);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: fixturePassword }).expect(401);
    expect(wrong.body.error).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(unknown.body.error.code).toBe(wrong.body.error.code);
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
    expect(wrong.headers['set-cookie']).toBeUndefined();
  });

  test('TC-003 an inactive user cannot log in even with the right password', async () => {
    await seedUsers(db.prisma);
    const response = await request(buildApp(db.prisma)).post('/api/auth/login').send({ email: 'inactive@example.com', password: fixturePassword }).expect(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  test('TC-004 private routes answer 401 without a session', async () => {
    await seedUsers(db.prisma);
    const app = buildApp(db.prisma);
    for (const [method, path] of [
      ['get', '/api/auth/me'], ['post', '/api/auth/logout'], ['get', '/api/clients'], ['get', '/api/clients/1'], ['post', '/api/clients'],
      ['patch', '/api/clients/1'], ['get', '/api/tickets'], ['get', '/api/tickets/1'], ['post', '/api/tickets'], ['patch', '/api/tickets/1'],
      ['patch', '/api/tickets/1/status'], ['get', '/api/dashboard'],
    ] as const) {
      const response = await request(app)[method](path).send({});
      expect(response.status, `${method} ${path}`).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    }
  });

  test('a user deactivated in the middle of a session loses access immediately', async () => {
    const { admin, users, app } = await startScenario(db.prisma);
    await admin.get('/api/clients').expect(200);

    await db.prisma.user.update({ where: { id: users.admin.id }, data: { active: false } });

    for (const path of ['/api/auth/me', '/api/clients', '/api/dashboard']) {
      const response = await admin.get(path);
      expect(response.status, path).toBe(401);
    }
    await request(app).post('/api/auth/login').send({ email: users.admin.email, password: fixturePassword }).expect(401);
  });

  test('a role change in the middle of a session is enforced from the database (both directions)', async () => {
    const { admin, users } = await startScenario(db.prisma);
    await admin.post('/api/clients').send({ name: 'Cliente Antes' }).expect(201);

    await db.prisma.user.update({ where: { id: users.admin.id }, data: { role: 'SUPPORT' } });
    await admin.post('/api/clients').send({ name: 'Cliente Depois' }).expect(403);
    expect((await admin.get('/api/auth/me').expect(200)).body.data.role).toBe('SUPPORT');
    expect(await db.prisma.client.count()).toBe(1);

    await db.prisma.user.update({ where: { id: users.admin.id }, data: { role: 'ADMIN' } });
    await admin.post('/api/clients').send({ name: 'Cliente Promovido' }).expect(201);
  });

  test('an expired token is rejected with the generic 401', async () => {
    const { users, app } = await startScenario(db.prisma);
    const expired = forgedCookie(String(users.admin.id), { expiresIn: -60 });
    const response = await request(app).get('/api/auth/me').set('Cookie', expired).expect(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
    // control: the same forged token with a valid lifetime is accepted, so the expiry was the only difference
    await request(app).get('/api/auth/me').set('Cookie', forgedCookie(String(users.admin.id), { expiresIn: 60 })).expect(200);
  });

  test('a token for a user that no longer exists is rejected', async () => {
    const { app } = await startScenario(db.prisma);
    await request(app).get('/api/auth/me').set('Cookie', forgedCookie('999999')).expect(401);
  });

  test('logout answers 204 and clears the cookie', async () => {
    const { admin } = await startScenario(db.prisma);
    const response = await admin.post('/api/auth/logout').expect(204);
    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toContain(`${sessionCookieName}=;`);
    expect(cookie).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(cookie).toContain('HttpOnly');
  });

  test('no response ever contains a password hash', async () => {
    const { admin, users } = await startScenario(db.prisma);
    const client = await makeClient(db.prisma, { name: 'Cliente Hash Demo' });
    await makeTicket(db.prisma, { clientId: client.id, createdById: users.admin.id });
    const bodies = [
      (await request(buildApp(db.prisma)).post('/api/auth/login').send({ email: users.admin.email, password: fixturePassword })).body,
      (await admin.get('/api/auth/me')).body,
      (await admin.get('/api/tickets')).body,
      (await admin.get('/api/tickets/1')).body,
      (await admin.get('/api/clients')).body,
      (await admin.get('/api/dashboard')).body,
      (await admin.post('/api/tickets').send({ title: 'Chamado novo', description: 'Descrição longa o bastante.', clientId: client.id })).body,
    ];
    for (const body of bodies) {
      const strings = collectStrings(body);
      expect(strings.some((value) => /passwordhash|password_hash/i.test(value))).toBe(false);
      expect(strings.some((value) => value.startsWith('$2'))).toBe(false);
    }
    expect(JSON.stringify(bodies)).not.toContain(users.admin.passwordHash);
  });

  test('invalid Origin on a write is rejected with 403 INVALID_ORIGIN and has no side effect', async () => {
    const { admin, app } = await startScenario(db.prisma);
    const login = await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({ email: 'admin@example.com', password: fixturePassword });
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe('INVALID_ORIGIN');
    expect(login.headers['set-cookie']).toBeUndefined();

    const create = await admin.post('/api/clients').set('Origin', 'https://evil.example').send({ name: 'Cliente Malicioso' }).expect(403);
    expect(create.body.error.code).toBe('INVALID_ORIGIN');
    expect(await db.prisma.client.count()).toBe(0);

    await admin.post('/api/clients').set('Origin', authConfig.appOrigin!).send({ name: 'Cliente Legítimo' }).expect(201);
    await admin.get('/api/clients').set('Origin', 'https://evil.example').expect(200); // reads are not origin-checked
  });

  test('login rate limit: the sixth attempt of one app instance is 429, a new instance starts fresh', async () => {
    await seedUsers(db.prisma);
    const app = buildApp(db.prisma);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app).post('/api/auth/login').send({ email: 'admin@example.com', password: 'wrong' }).expect(401);
    }
    const limited = await request(app).post('/api/auth/login').send({ email: 'admin@example.com', password: fixturePassword });
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
    await login(buildApp(db.prisma), 'admin@example.com');
  });
});
