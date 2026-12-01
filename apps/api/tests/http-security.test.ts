import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { describe, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { createLogger, parseLogLevel, type Logger } from '../src/shared/logger.js';
import { admin, authConfig, cookieFor, createTestApp, seedClient } from './support/fakes.js';

function capture() {
  const lines: string[] = [];
  const logger = createLogger('debug', (line) => lines.push(line));
  return { logger, entries: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>), raw: () => lines.join('') };
}

describe('error responses', () => {
  test('repository failures return 500 without leaking details and are logged safely', async () => {
    const { logger, entries, raw } = capture();
    const { app, fakes } = createTestApp({ logger });
    seedClient(fakes);
    fakes.state.failWith = Object.assign(new Error('connect ECONNREFUSED mysql://root:hunter2@10.0.0.5/db'), { code: 'ECONNREFUSED' });
    // authentication reads the user first, so fail only the data repositories
    fakes.repositories.users.findById = async (id) => fakes.users.find((user) => user.id === id) ?? null;

    const response = await request(app).get('/api/clients').set('Cookie', cookieFor(admin.id)).expect(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.', requestId: response.headers['x-request-id'] },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/hunter2|ECONNREFUSED|stack/);
    expect(raw()).not.toMatch(/hunter2|10\.0\.0\.5|stack/);
    expect(entries()).toContainEqual(expect.objectContaining({
      level: 'error', event: 'unhandled_error', requestId: response.headers['x-request-id'], errorName: 'Error', errorCode: 'ECONNREFUSED',
    }));
  });

  test('an oversized JSON body is a 413 with a safe error, not a 500', async () => {
    const { app } = createTestApp();
    const response = await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'x'.repeat(200_000) }).expect(413);
    expect(response.body.error).toEqual({ code: 'PAYLOAD_TOO_LARGE', message: 'Corpo da requisição muito grande.', requestId: response.headers['x-request-id'] });
  });

  test('malformed JSON is a 400 with requestId', async () => {
    const { app } = createTestApp();
    const response = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":').expect(400);
    expect(response.body.error).toMatchObject({ code: 'INVALID_JSON', requestId: response.headers['x-request-id'] });
  });

  test('unknown /api routes return JSON 404 with requestId', async () => {
    const { app } = createTestApp();
    for (const path of ['/api/nope', '/api/clients/1/nope']) {
      const response = await request(app).get(path).set('Cookie', cookieFor(1)).expect(404);
      expect(response.body.error).toEqual({ code: 'NOT_FOUND', message: 'Rota não encontrada.', requestId: response.headers['x-request-id'] });
    }
  });

  test('the static fallback returns JSON 404 with requestId for non-HTML requests', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'mf-servicedesk-'));
    try {
      await writeFile(join(directory, 'index.html'), '<h1>MF</h1>');
      const response = await request(createApp({ webDirectory: directory })).get('/qualquer').set('Accept', 'application/json').expect(404);
      expect(response.body.error).toMatchObject({ code: 'NOT_FOUND', requestId: response.headers['x-request-id'] });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  test('a missing index.html is reported as JSON with requestId', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'mf-servicedesk-'));
    try {
      const response = await request(createApp({ webDirectory: directory })).get('/login').set('Accept', 'text/html').expect(404);
      expect(response.body.error.requestId).toBe(response.headers['x-request-id']);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  test('rejects an untrusted Origin on writes to the new routes', async () => {
    const { app } = createTestApp();
    const response = await request(app).post('/api/tickets').set('Cookie', cookieFor(1)).set('Origin', 'https://evil.example').send({}).expect(403);
    expect(response.body.error.code).toBe('INVALID_ORIGIN');
    await request(app).post('/api/clients').set('Cookie', cookieFor(1)).set('Origin', authConfig.appOrigin!).send({ name: 'Cliente Novo' }).expect(201);
  });
});

describe('request logging', () => {
  test('writes one JSON line per request without query string, cookies or bodies', async () => {
    const { logger, entries, raw } = capture();
    const { app } = createTestApp({ logger });
    await request(app).get('/api/clients?search=segredo').set('Cookie', cookieFor(1)).expect(200);
    await request(app).post('/api/auth/login').send({ email: 'x@example.com', password: 'super-secret-password' }).expect(401);

    const lines = entries();
    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual({
      level: 'info', time: expect.any(String), requestId: expect.any(String), method: 'GET', path: '/api/clients', statusCode: 200, durationMs: expect.any(Number),
    });
    expect(lines[1]).toMatchObject({ level: 'warn', method: 'POST', path: '/api/auth/login', statusCode: 401 });
    expect(raw()).not.toMatch(/segredo|super-secret|mf_session|eyJ/);
  });

  test('respects the log level', () => {
    const lines: string[] = [];
    const logger: Logger = createLogger(parseLogLevel('warn'), (line) => lines.push(line));
    logger.log('info', { a: 1 });
    logger.log('error', { a: 2 });
    expect(lines).toHaveLength(1);
    expect(createLogger('silent', (line) => lines.push(line)).log('error', {})).toBeUndefined();
    expect(lines).toHaveLength(1);
    expect(parseLogLevel(undefined)).toBe('info');
    expect(() => parseLogLevel('verbose')).toThrow('LOG_LEVEL');
  });
});

describe('trust proxy and login rate limit', () => {
  test('limits per real client IP forwarded by the local proxy', async () => {
    const { app } = createTestApp();
    const attempt = (ip: string) => request(app).post('/api/auth/login').set('X-Forwarded-For', ip).send({ email: 'nobody@example.com', password: 'wrong' });
    for (let count = 0; count < 5; count += 1) await attempt('203.0.113.7').expect(401);
    const limited = await attempt('203.0.113.7').expect(429);
    expect(limited.body.error).toMatchObject({ code: 'RATE_LIMITED', requestId: limited.headers['x-request-id'] });
    await attempt('203.0.113.8').expect(401);
  });
});