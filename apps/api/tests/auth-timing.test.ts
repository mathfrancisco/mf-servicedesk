import request from 'supertest';
import { describe, expect, test, vi } from 'vitest';

vi.mock('bcryptjs', async (importOriginal) => {
  const original = await importOriginal<typeof import('bcryptjs')>();
  return { ...original, compare: vi.fn(original.compare) };
});

const { compare, hash } = await import('bcryptjs');
const { createApp } = await import('../src/app.js');

describe('login timing', () => {
  test('unknown and inactive users still run a bcrypt comparison and get the generic 401', async () => {
    const inactive = { id: 1, name: 'X', email: 'inactive@example.com', passwordHash: await hash('valid-password', 4), role: 'ADMIN' as const, active: false };
    const users = {
      findByEmail: async (email: string) => (email === inactive.email ? inactive : null),
      findById: async () => null,
    };
    const app = createApp({ users, auth: { jwtSecret: 'test-secret-that-is-long-enough-for-jwt-signing' } });
    vi.mocked(compare).mockClear();

    const unknown = await request(app).post('/api/auth/login').set('X-Forwarded-For', '198.51.100.1').send({ email: 'ghost@example.com', password: 'valid-password' }).expect(401);
    expect(compare).toHaveBeenCalledTimes(1);
    const dummyHash = vi.mocked(compare).mock.calls[0]![1];
    expect(dummyHash).toMatch(/^\$2b\$12\$/);

    const inactiveResponse = await request(app).post('/api/auth/login').set('X-Forwarded-For', '198.51.100.2').send({ email: inactive.email, password: 'valid-password' }).expect(401);
    expect(compare).toHaveBeenCalledTimes(2);
    expect(vi.mocked(compare).mock.calls[1]![1]).toBe(dummyHash);
    expect(inactiveResponse.body.error.code).toBe(unknown.body.error.code);
  });
});