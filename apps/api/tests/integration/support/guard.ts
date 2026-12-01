/**
 * Safety guard for every integration test that touches MySQL.
 *
 * Integration tests read ONLY TEST_DATABASE_URL (never DATABASE_URL) and refuse to run unless the
 * target is clearly a disposable local database. Pure function: it never opens a connection and
 * never puts the URL (or its password) in an error message.
 */
export const testDatabaseVariable = 'TEST_DATABASE_URL';

const allowedHosts = ['127.0.0.1', 'localhost'];
const requiredDatabaseSuffix = '_integration_test';

export class UnsafeTestDatabaseError extends Error {
  constructor(reason: string) {
    super(`${testDatabaseVariable} recusada: ${reason}`);
    this.name = 'UnsafeTestDatabaseError';
  }
}

export function guardTestDatabaseUrl(environment: Record<string, string | undefined> = process.env): string {
  const value = environment[testDatabaseVariable];
  if (!value) {
    throw new UnsafeTestDatabaseError(
      `variável ausente. Defina ${testDatabaseVariable}=mysql://usuario:senha@127.0.0.1:3307/<nome>${requiredDatabaseSuffix} (banco descartável). Os testes de integração não são pulados em silêncio.`,
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new UnsafeTestDatabaseError('valor não é uma URL válida.');
  }

  if (url.protocol !== 'mysql:') throw new UnsafeTestDatabaseError('o protocolo deve ser mysql:.');
  if (!allowedHosts.includes(url.hostname)) throw new UnsafeTestDatabaseError('o host deve ser 127.0.0.1 ou localhost.');

  const databaseName = decodeURIComponent(url.pathname.slice(1));
  if (!databaseName.endsWith(requiredDatabaseSuffix)) {
    throw new UnsafeTestDatabaseError(`o nome do banco deve terminar em ${requiredDatabaseSuffix}.`);
  }

  const port = url.port === '' ? 3306 : Number(url.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new UnsafeTestDatabaseError('porta inválida.');
  if (port === 3306 && environment.CI !== 'true') {
    throw new UnsafeTestDatabaseError('a porta 3306 só é aceita com CI=true (serviço MySQL descartável do CI).');
  }

  return value;
}
