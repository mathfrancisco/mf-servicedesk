import { describe, expect, test } from 'vitest';
import { guardTestDatabaseUrl, UnsafeTestDatabaseError } from './support/guard.js';

// Pure checks: the guard never opens a connection, so this file also runs with the unit tests (no database).
const good = 'mysql://root:secret-pass@127.0.0.1:3307/mf_integration_test';
const refuse = (environment: Record<string, string | undefined>, pattern: RegExp) => {
  const run = () => guardTestDatabaseUrl(environment);
  expect(run).toThrow(UnsafeTestDatabaseError);
  expect(run).toThrow(pattern);
  try {
    run();
  } catch (error) {
    expect((error as Error).message).not.toContain('secret-pass');
  }
};

describe('integration test database guard', () => {
  test('accepts a loopback disposable database', () => {
    expect(guardTestDatabaseUrl({ TEST_DATABASE_URL: good })).toBe(good);
    expect(guardTestDatabaseUrl({ TEST_DATABASE_URL: 'mysql://u:p@localhost:3307/ci_integration_test' })).toContain('localhost');
  });

  test('fails loudly when the variable is missing, and ignores DATABASE_URL', () => {
    refuse({}, /ausente/);
    refuse({ DATABASE_URL: good }, /ausente/);
    refuse({ TEST_DATABASE_URL: '' }, /ausente/);
  });

  test('refuses non-loopback hosts', () => {
    refuse({ TEST_DATABASE_URL: 'mysql://root:secret-pass@db.example.com:3307/mf_integration_test' }, /host/);
    refuse({ TEST_DATABASE_URL: 'mysql://root:secret-pass@10.0.0.5:3307/mf_integration_test' }, /host/);
    refuse({ TEST_DATABASE_URL: 'mysql://root:secret-pass@127.0.0.1.evil.test:3307/mf_integration_test' }, /host/);
  });

  test('refuses a database whose name does not end in _integration_test', () => {
    refuse({ TEST_DATABASE_URL: 'mysql://root:secret-pass@127.0.0.1:3307/mf_test' }, /nome do banco/);
    refuse({ TEST_DATABASE_URL: 'mysql://root:secret-pass@127.0.0.1:3307/mf_integration_test_backup' }, /nome do banco/);
    refuse({ TEST_DATABASE_URL: 'mysql://root:secret-pass@127.0.0.1:3307/' }, /nome do banco/);
  });

  test('refuses port 3306 (explicit or implicit) unless CI=true', () => {
    refuse({ TEST_DATABASE_URL: 'mysql://root:secret-pass@127.0.0.1:3306/mf_integration_test' }, /3306/);
    refuse({ TEST_DATABASE_URL: 'mysql://root:secret-pass@127.0.0.1/mf_integration_test' }, /3306/);
    refuse({ TEST_DATABASE_URL: 'mysql://root:secret-pass@127.0.0.1:3306/mf_integration_test', CI: 'false' }, /3306/);
    expect(guardTestDatabaseUrl({ TEST_DATABASE_URL: 'mysql://root:secret-pass@127.0.0.1:3306/mf_integration_test', CI: 'true' })).toContain(':3306/');
  });

  test('refuses other protocols and garbage', () => {
    refuse({ TEST_DATABASE_URL: 'postgresql://root:secret-pass@127.0.0.1:5433/mf_integration_test' }, /protocolo/);
    refuse({ TEST_DATABASE_URL: 'not a url secret-pass' }, /URL válida/);
  });
});
