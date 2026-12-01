import { createServer } from 'node:net';
import request from 'supertest';
import { afterEach, describe, expect, test } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDatabaseHealth, type DatabaseHealth } from '../../src/config/database.js';
import { testDatabaseUrl } from './support/database.js';

const opened: DatabaseHealth[] = [];
const health = (url: string) => {
  const database = createDatabaseHealth(url, { requireVerifiedTls: false });
  opened.push(database);
  return database;
};
afterEach(async () => {
  await Promise.all(opened.splice(0).map((database) => database.close()));
});

/** A loopback port that nothing listens on: bind to port 0, read the port, release it. */
async function unusedLoopbackPort() {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

describe('health and readiness with the real mysql2 check', () => {
  test('TC-023 /api/health is 200 without touching the database', async () => {
    const response = await request(createApp()).get('/api/health').expect(200);
    expect(response.body).toEqual({ status: 'ok', service: 'mf-servicedesk', version: '1.0.0' });
  });

  test('/api/ready is 200 with the real database', async () => {
    const app = createApp({ database: health(testDatabaseUrl()) });
    const response = await request(app).get('/api/ready').expect(200);
    expect(response.body).toEqual({ status: 'ready', database: 'connected' });
    await request(app).get('/api/ready').expect(200); // pool is reusable
  });

  test('TC-024 /api/ready is 503 within its timeout when nothing listens on the port, and /api/health stays 200', async () => {
    const url = new URL(testDatabaseUrl());
    url.port = String(await unusedLoopbackPort());
    const app = createApp({ database: health(url.toString()) });

    const startedAt = Date.now();
    const response = await request(app).get('/api/ready').expect(503);
    const elapsed = Date.now() - startedAt;
    expect(response.body).toEqual({ status: 'not_ready', database: 'unavailable' });
    expect(JSON.stringify(response.body)).not.toMatch(/127\.0\.0\.1|ECONNREFUSED|mysql/i);
    expect(elapsed).toBeLessThan(5_000); // connectTimeout and query timeout are 2 s each
    await request(app).get('/api/health').expect(200);
  });
});
