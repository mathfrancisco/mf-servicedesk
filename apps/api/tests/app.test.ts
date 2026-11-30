import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/environment.js';

test('expõe a verificação de saúde do processo', async () => {
  await request(createApp()).get('/api/health').expect(200, {
    status: 'ok',
    service: 'mf-servicedesk',
    version: '1.0.0',
  });
});

test('retorna readiness apenas quando o banco responde', async () => {
  await request(createApp({ database: { isAvailable: async () => true, close: async () => {} } }))
    .get('/api/ready')
    .expect(200, { status: 'ready', database: 'connected' });

  await request(createApp({ database: { isAvailable: async () => false, close: async () => {} } }))
    .get('/api/ready')
    .expect(503, { status: 'not_ready', database: 'unavailable' });
});

test('rejeita configuração de banco ausente ou inválida antes de iniciar', () => {
  expect(() => loadConfig({})).toThrow('DATABASE_URL deve estar definida.');
  expect(() => loadConfig({ DATABASE_URL: 'postgresql://user:password@localhost:5432/db' }))
    .toThrow('DATABASE_URL deve informar protocolo mysql, usuário, senha, host, porta e banco.');
  expect(() => loadConfig({ DATABASE_URL: 'mysql://user:password@localhost:0/db' }))
    .toThrow('DATABASE_URL deve informar protocolo mysql, usuário, senha, host, porta e banco.');
  expect(() => loadConfig({ DATABASE_URL: 'mysql://user:password@localhost:3306/db', PORT: '0' }))
    .toThrow('PORT deve ser um inteiro de 1 a 65535.');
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
