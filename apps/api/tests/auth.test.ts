import express from 'express';
import cookieParser from 'cookie-parser';
import { hash } from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthMiddleware, sessionCookieName } from '../src/modules/auth/auth.middleware.js';
import type { AuthConfig, AuthUser, AuthUserRepository } from '../src/modules/auth/auth.types.js';

const config: AuthConfig = {
  jwtSecret: 'test-secret-that-is-long-enough-for-jwt-signing',
  appOrigin: 'http://localhost:3000',
};

function sessionCookie(response: { headers: Record<string, string | string[] | undefined> }) {
  const cookie = response.headers['set-cookie'];
  expect(cookie).toBeDefined();
  return Array.isArray(cookie) ? cookie[0]! : cookie!;
}

async function createUsers(active = true, role: AuthUser['role'] = 'ADMIN'): Promise<{ users: AuthUserRepository; user: AuthUser }> {
  const user: AuthUser = {
    id: 1,
    name: 'Admin Demo',
    email: 'admin@example.com',
    passwordHash: await hash('valid-password', 4),
    role,
    active,
  };
  return {
    user,
    users: {
      findByEmail: async (email) => email === user.email ? user : null,
      findById: async (id) => id === user.id ? user : null,
    },
  };
}

describe('authentication routes', () => {
  test('logs in an active user without returning the password hash', async () => {
    const { users } = await createUsers();
    const response = await request(createApp({ users, auth: config }))
      .post('/api/auth/login')
      .set('Origin', config.appOrigin!)
      .send({ email: 'ADMIN@EXAMPLE.COM', password: 'valid-password' })
      .expect(200);

    expect(response.body).toEqual({ data: { id: 1, name: 'Admin Demo', email: 'admin@example.com', role: 'ADMIN' } });
    const cookie = sessionCookie(response);
    expect(cookie).toContain(`${sessionCookieName}=`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
  });

  test('rejects invalid credentials and inactive accounts with the same generic error', async () => {
    const active = await createUsers();
    const inactive = await createUsers(false);

    const wrongPassword = await request(createApp({ users: active.users, auth: config }))
      .post('/api/auth/login')
      .send({ email: active.user.email, password: 'wrong-password' })
      .expect(401);
    const inactiveUser = await request(createApp({ users: inactive.users, auth: config }))
      .post('/api/auth/login')
      .send({ email: inactive.user.email, password: 'valid-password' })
      .expect(401);

    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(inactiveUser.body.error).toMatchObject({
      code: wrongPassword.body.error.code,
      message: wrongPassword.body.error.message,
    });
  });

  test('reads and clears a session cookie', async () => {
    const { users } = await createUsers();
    const app = createApp({ users, auth: config });
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: 'valid-password' })
      .expect(200);
    const cookie = sessionCookie(login);

    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(200, {
      data: { id: 1, name: 'Admin Demo', email: 'admin@example.com', role: 'ADMIN' },
    });
    const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(204);
    expect(sessionCookie(logout)).toContain(`${sessionCookieName}=;`);
  });

  test('rejects malformed input, untrusted write origins, and a sixth login attempt', async () => {
    const { users } = await createUsers();
    const app = createApp({ users, auth: config });
    await request(app).post('/api/auth/login').send({ email: 'not-an-email', password: '' }).expect(400);
    await request(app).post('/api/auth/login').set('Origin', 'https://untrusted.example').send({}).expect(403);
    const rateLimitedApp = createApp({ users, auth: config });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(rateLimitedApp).post('/api/auth/login').send({ email: 'admin@example.com', password: 'wrong' }).expect(401);
    }
    await request(rateLimitedApp).post('/api/auth/login').send({ email: 'admin@example.com', password: 'wrong' }).expect(429);
  });
});

test('rejects SUPPORT for client mutations after loading the current session user', async () => {
  const { users } = await createUsers(true, 'SUPPORT');
  const { authenticate, requireRole } = createAuthMiddleware(users, config);
  const app = express();
  app.use(cookieParser());
  app.use((request, _response, next) => {
    request.requestId = 'request-id';
    next();
  });
  app.post('/clients', authenticate, requireRole('ADMIN'), (_request, response) => response.status(201).end());

  const login = await request(createApp({ users, auth: config }))
    .post('/api/auth/login')
    .send({ email: 'admin@example.com', password: 'valid-password' })
    .expect(200);
  await request(app).post('/clients').set('Cookie', sessionCookie(login)).expect(403);
});

describe('session verification', () => {
  test('a database failure while loading the session user is a 500, not a 401', async () => {
    const { user } = await createUsers();
    const users: AuthUserRepository = {
      findByEmail: async () => user,
      findById: async () => {
        throw new Error('database down');
      },
    };
    const response = await request(createApp({ users, auth: config }))
      .get('/api/auth/me')
      .set('Cookie', `${sessionCookieName}=${jwt.sign({ sub: '1' }, config.jwtSecret, { algorithm: 'HS256' })}`)
      .expect(500);
    expect(response.body.error).toMatchObject({ code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' });
    expect(JSON.stringify(response.body)).not.toContain('database down');
  });

  test('only HS256 tokens, with a numeric subject, are accepted', async () => {
    const { users } = await createUsers();
    const app = createApp({ users, auth: config });
    const cookie = (token: string) => `${sessionCookieName}=${token}`;
    await request(app).get('/api/auth/me').set('Cookie', cookie(jwt.sign({ sub: '1' }, config.jwtSecret, { algorithm: 'HS256' }))).expect(200);
    await request(app).get('/api/auth/me').set('Cookie', cookie(jwt.sign({ sub: '1' }, config.jwtSecret, { algorithm: 'HS384' }))).expect(401);
    await request(app).get('/api/auth/me').set('Cookie', cookie(jwt.sign({ sub: '1' }, 'another-secret-that-is-long-enough-for-jwt', { algorithm: 'HS256' }))).expect(401);
    await request(app).get('/api/auth/me').set('Cookie', cookie(jwt.sign({ sub: 'abc' }, config.jwtSecret, { algorithm: 'HS256' }))).expect(401);
    await request(app).get('/api/auth/me').set('Cookie', cookie(jwt.sign({ sub: '99999999999' }, config.jwtSecret, { algorithm: 'HS256' }))).expect(401);
    await request(app).get('/api/auth/me').set('Cookie', cookie('not-a-jwt')).expect(401);
    await request(app).get('/api/auth/me').expect(401);
  });
});
describe('logout', () => {
  const cleared = (response: { headers: Record<string, string | string[] | undefined> }) => {
    const cookies = ([] as string[]).concat(response.headers['set-cookie'] ?? []);
    expect(cookies.filter((cookie) => cookie.startsWith(`${sessionCookieName}=;`))).toHaveLength(1);
  };
  const cookieFor = (sub: string, options: jwt.SignOptions = {}) =>
    `${sessionCookieName}=${jwt.sign({ sub }, config.jwtSecret, { algorithm: 'HS256', ...options })}`;

  test('clears the cookie on 401 for missing, invalid, expired and inactive-user sessions', async () => {
    const active = await createUsers();
    const inactive = await createUsers(false);
    const app = createApp({ users: active.users, auth: config });
    cleared(await request(app).post('/api/auth/logout').expect(401));
    cleared(await request(app).post('/api/auth/logout').set('Cookie', `${sessionCookieName}=garbage`).expect(401));
    cleared(await request(app).post('/api/auth/logout').set('Cookie', cookieFor('1', { expiresIn: -10 })).expect(401));
    cleared(await request(createApp({ users: inactive.users, auth: config })).post('/api/auth/logout').set('Cookie', cookieFor('1')).expect(401));
  });

  test('returns 204 and clears the cookie once for a valid session', async () => {
    const { users } = await createUsers();
    cleared(await request(createApp({ users, auth: config })).post('/api/auth/logout').set('Cookie', cookieFor('1')).expect(204));
  });

  test('a database failure is still a 500, and keeps the origin check', async () => {
    const { user } = await createUsers();
    const users: AuthUserRepository = { findByEmail: async () => user, findById: async () => { throw new Error('down'); } };
    const app = createApp({ users, auth: config });
    await request(app).post('/api/auth/logout').set('Cookie', cookieFor('1')).expect(500);
    const forbidden = await request(app).post('/api/auth/logout').set('Origin', 'https://evil.example').set('Cookie', cookieFor('1')).expect(403);
    expect(forbidden.headers['set-cookie']).toBeUndefined();
  });

  test('the session cookie and the JWT share the configured lifetime', async () => {
    const { users } = await createUsers();
    const app = createApp({ users, auth: { ...config, jwtExpiresIn: '1h' } });
    const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.com', password: 'valid-password' }).expect(200);
    const cookie = sessionCookie(login);
    expect(cookie).toContain('Max-Age=3600');
    const payload = jwt.decode(cookie.split(';')[0]!.split('=')[1]!) as { iat: number; exp: number };
    expect(payload.exp - payload.iat).toBe(3600);
  });
});