import { describe, expect, test } from 'vitest';
import { toMysqlOptions } from '../src/config/database.js';

const base = 'mysql://user:pa%40ss%2Fword@db.example.com:3306/servicedesk';
const relaxed = { requireVerifiedTls: false };
const verified = { requireVerifiedTls: true };
const readCa = (path: string) => {
  if (path !== '/certs/ca.pem') throw new Error(`ENOENT ${base}`);
  return Buffer.from('CA-PEM');
};

describe('toMysqlOptions', () => {
  test('leaves URLs without TLS parameters unchanged', () => {
    expect(toMysqlOptions(base, relaxed, readCa)).toEqual({ uri: base });
    expect(toMysqlOptions(base, verified, readCa)).toEqual({ uri: base });
  });

  test('strips Prisma-only parameters but keeps URL-encoded credentials', () => {
    const { uri, ssl } = toMysqlOptions(`${base}?connection_limit=5&pool_timeout=10`, relaxed, readCa);
    expect(uri).toBe(base);
    expect(ssl).toBeUndefined();
  });

  test('strict with a CA verifies certificate and hostname using that CA', () => {
    const { uri, ssl } = toMysqlOptions(`${base}?sslaccept=strict&sslcert=/certs/ca.pem&connection_limit=1`, verified, readCa);
    expect(uri).toBe(base);
    expect(ssl).toEqual({ rejectUnauthorized: true, verifyIdentity: true, ca: Buffer.from('CA-PEM') });
  });

  test('sslcert alone is treated as strict', () => {
    expect(toMysqlOptions(`${base}?sslcert=/certs/ca.pem`, relaxed, readCa).ssl).toMatchObject({ rejectUnauthorized: true, verifyIdentity: true });
  });

  test('strict without a CA uses the default trust store', () => {
    const { ssl } = toMysqlOptions(`${base}?sslaccept=strict`, relaxed, readCa);
    expect(ssl).toEqual({ rejectUnauthorized: true, verifyIdentity: true });
    expect(ssl).not.toHaveProperty('ca');
  });

  test('a missing CA file fails with a safe message', () => {
    let message = '';
    try {
      toMysqlOptions(`${base}?sslaccept=strict&sslcert=/certs/missing.pem`, relaxed, readCa);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/sslcert/);
    expect(message).not.toContain('example.com');
    expect(message).not.toContain('pa%40ss');
  });

  test('accept_invalid_certs works only when verified TLS is not required', () => {
    expect(toMysqlOptions(`${base}?sslaccept=accept_invalid_certs`, relaxed, readCa).ssl).toEqual({ rejectUnauthorized: false });
    expect(() => toMysqlOptions(`${base}?sslaccept=accept_invalid_certs`, verified, readCa)).toThrow(/produção nem com APP_ORIGIN https/);
  });

  test('rejects unknown sslaccept values', () => {
    expect(() => toMysqlOptions(`${base}?sslaccept=whatever`, relaxed, readCa)).toThrow(/sslaccept/);
  });
});
