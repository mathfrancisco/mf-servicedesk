import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { test } from 'vitest';
import { createApp } from '../src/app.js';

test('expõe a verificação de saúde do processo', async () => {
  await request(createApp()).get('/api/health').expect(200, {
    status: 'ok',
    service: 'mf-servicedesk',
    version: '1.0.0',
  });
});

test('serve a SPA e reserva o prefixo da API', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mf-servicedesk-'));
  try {
    await writeFile(join(directory, 'index.html'), '<h1>MF ServiceDesk</h1>');
    const app = createApp({ webDirectory: directory });

    await request(app).get('/login').set('Accept', 'text/html').expect(200, /MF ServiceDesk/);
    await request(app).get('/api/inexistente').set('Accept', 'text/html').expect(404);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
