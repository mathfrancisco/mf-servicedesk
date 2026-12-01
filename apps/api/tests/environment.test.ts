import { describe, expect, test } from 'vitest';
import { loadConfig } from '../src/config/environment.js';

const valid = {
  DATABASE_URL: 'mysql://user:password@localhost:3306/db',
  JWT_SECRET: 'x'.repeat(32),
  APP_ORIGIN: 'http://localhost:3000',
};

describe('loadConfig', () => {
  test('applies defaults', () => {
    expect(loadConfig(valid)).toEqual({
      databaseUrl: valid.DATABASE_URL,
      port: 3000,
      jwtSecret: valid.JWT_SECRET,
      jwtExpiresIn: '8h',
      appOrigin: 'http://localhost:3000',
      cookieSecure: false,
      requireVerifiedTls: false,
      logLevel: 'info',
    });
  });

  test('requires DATABASE_URL, JWT_SECRET and APP_ORIGIN', () => {
    expect(() => loadConfig({ ...valid, DATABASE_URL: undefined })).toThrow('DATABASE_URL deve estar definida.');
    expect(() => loadConfig({ ...valid, DATABASE_URL: 'not a url' })).toThrow('DATABASE_URL deve ser uma URL MySQL válida.');
    expect(() => loadConfig({ ...valid, DATABASE_URL: 'mysql://user@localhost:3306/db' })).toThrow('DATABASE_URL deve informar');
    expect(() => loadConfig({ ...valid, JWT_SECRET: 'curto' })).toThrow('JWT_SECRET deve ter pelo menos 32 caracteres.');
    expect(() => loadConfig({ ...valid, JWT_SECRET: undefined })).toThrow('JWT_SECRET');
    expect(() => loadConfig({ ...valid, APP_ORIGIN: undefined })).toThrow('APP_ORIGIN deve estar definida.');
    expect(() => loadConfig({ ...valid, APP_ORIGIN: 'http://localhost:3000/path' })).toThrow('APP_ORIGIN deve ser uma origem HTTP(S) válida.');
    expect(() => loadConfig({ ...valid, APP_ORIGIN: 'ftp://example.com' })).toThrow('APP_ORIGIN deve ser uma origem HTTP(S) válida.');
  });

  test('validates PORT', () => {
    expect(loadConfig({ ...valid, PORT: '8080' }).port).toBe(8080);
    for (const PORT of ['0', '65536', 'abc', '1.5']) {
      expect(() => loadConfig({ ...valid, PORT })).toThrow('PORT deve ser um inteiro de 1 a 65535.');
    }
  });

  test('accepts JWT_EXPIRES_IN as a positive integer with s, m, h or d, up to 8 hours', () => {
    for (const value of ['30s', '15m', '1h', '8h', '480m', '28800s']) {
      expect(loadConfig({ ...valid, JWT_EXPIRES_IN: value }).jwtExpiresIn).toBe(value);
    }
    expect(loadConfig({ ...valid, JWT_EXPIRES_IN: '' }).jwtExpiresIn).toBe('8h');
  });

  test('rejects ambiguous, invalid or too long JWT_EXPIRES_IN', () => {
    for (const value of ['3600', 'abc', '0h', '0', '-1h', '1.5h', '1 h', '9h', '481m', '28801s', '2d', '1w', '99999999999999999999h', ' 8h']) {
      expect(() => loadConfig({ ...valid, JWT_EXPIRES_IN: value }), value).toThrow('JWT_EXPIRES_IN deve ser um inteiro positivo');
    }
  });

  test('marks cookies and database TLS as secure in production or with an https origin', () => {
    expect(loadConfig({ ...valid, NODE_ENV: 'production' })).toMatchObject({ cookieSecure: true, requireVerifiedTls: true });
    expect(loadConfig({ ...valid, APP_ORIGIN: 'https://desk.example.com' })).toMatchObject({ cookieSecure: true, requireVerifiedTls: true });
    expect(loadConfig({ ...valid, NODE_ENV: 'development' })).toMatchObject({ cookieSecure: false, requireVerifiedTls: false });
  });

  test('in production refuses an http origin except localhost or 127.0.0.1', () => {
    const production = { ...valid, NODE_ENV: 'production' };
    for (const APP_ORIGIN of ['http://desk.example.com', 'http://10.0.0.5:3000', 'http://localhost.evil.com']) {
      expect(() => loadConfig({ ...production, APP_ORIGIN })).toThrow('APP_ORIGIN deve usar https:// em produção');
    }
    for (const APP_ORIGIN of ['http://localhost', 'http://localhost:3400', 'http://127.0.0.1:3400', 'https://desk.example.com']) {
      expect(loadConfig({ ...production, APP_ORIGIN }).appOrigin).toBe(APP_ORIGIN);
    }
    expect(loadConfig({ ...valid, APP_ORIGIN: 'http://desk.example.com' }).cookieSecure).toBe(false);
  });

  test('validates LOG_LEVEL', () => {
    expect(loadConfig({ ...valid, LOG_LEVEL: 'warn' }).logLevel).toBe('warn');
    expect(() => loadConfig({ ...valid, LOG_LEVEL: 'verbose' })).toThrow('LOG_LEVEL');
  });
});