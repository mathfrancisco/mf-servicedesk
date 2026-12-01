import { readFileSync } from 'node:fs';
import { createPool, type SslOptions } from 'mysql2/promise';

export type DatabaseHealth = {
  isAvailable(): Promise<boolean>;
  close(): Promise<void>;
};

// Prisma-only connection string parameters; mysql2 would warn about or misread them.
const prismaOnlyParameters = [
  'sslaccept', 'sslcert', 'sslidentity', 'sslpassword', 'connection_limit', 'pool_timeout',
  'connect_timeout', 'socket_timeout', 'statement_cache_size', 'schema',
];

/**
 * Maps DATABASE_URL (Prisma syntax) to mysql2 options. Pure apart from reading the CA file. Errors never include the URL.
 * `requireVerifiedTls` is decided by the caller (production or https APP_ORIGIN) and forbids accept_invalid_certs.
 */
export function toMysqlOptions(
  databaseUrl: string,
  { requireVerifiedTls }: { requireVerifiedTls: boolean },
  readFile: (path: string) => Buffer = readFileSync,
): { uri: string; ssl?: SslOptions } {
  const url = new URL(databaseUrl);
  const sslAccept = url.searchParams.get('sslaccept');
  const sslCert = url.searchParams.get('sslcert');
  for (const name of prismaOnlyParameters) url.searchParams.delete(name);
  const uri = url.toString();

  if (sslAccept !== null && sslAccept !== 'strict' && sslAccept !== 'accept_invalid_certs') {
    throw new Error('DATABASE_URL: sslaccept deve ser strict ou accept_invalid_certs.');
  }
  if (sslAccept === 'accept_invalid_certs' && requireVerifiedTls) {
    throw new Error('DATABASE_URL: sslaccept=accept_invalid_certs não é permitido em produção nem com APP_ORIGIN https.');
  }
  if (sslAccept === null && !sslCert) return { uri };

  let ca: Buffer | undefined;
  if (sslCert) {
    try {
      ca = readFile(sslCert);
    } catch {
      throw new Error('DATABASE_URL: não foi possível ler o arquivo de CA informado em sslcert.');
    }
  }
  const strict = sslAccept !== 'accept_invalid_certs';
  return { uri, ssl: { rejectUnauthorized: strict, ...(strict ? { verifyIdentity: true } : {}), ...(ca ? { ca } : {}) } };
}

export function createDatabaseHealth(databaseUrl: string, tls: { requireVerifiedTls: boolean }): DatabaseHealth {
  const pool = createPool({
    ...toMysqlOptions(databaseUrl, tls),
    connectionLimit: 1,
    waitForConnections: false,
    connectTimeout: 2_000,
  });
  let availabilityCheck: Promise<boolean> | undefined;

  async function checkAvailability() {
    try {
      await pool.query({ sql: 'SELECT 1', timeout: 2_000 });
      return true;
    } catch {
      return false;
    }
  }

  return {
    isAvailable() {
      if (!availabilityCheck) {
        const check = checkAvailability();
        availabilityCheck = check;
        void check.finally(() => {
          if (availabilityCheck === check) {
            availabilityCheck = undefined;
          }
        });
      }

      return availabilityCheck!;
    },
    async close() {
      await pool.end();
    },
  };
}
