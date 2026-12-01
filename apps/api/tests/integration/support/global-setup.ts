import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { guardTestDatabaseUrl } from './guard.js';

/** Applies the real Prisma migrations to the guarded test database once per run. No shell, no .env reliance. */
export default function setup() {
  const url = guardTestDatabaseUrl();
  const root = fileURLToPath(new URL('../../../../../', import.meta.url));
  const prismaCli = fileURLToPath(new URL('../../../../../node_modules/prisma/build/index.js', import.meta.url));
  const schema = fileURLToPath(new URL('../../../prisma/schema.prisma', import.meta.url));

  try {
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy', '--schema', schema], {
      cwd: root,
      // DATABASE_URL is forced to the guarded URL so a .env file loaded by the CLI cannot redirect the migration.
      env: { ...process.env, DATABASE_URL: url },
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
      timeout: 120_000,
    });
  } catch (error) {
    const { stderr, stdout } = error as { stderr?: string; stdout?: string };
    const detail = `${stdout ?? ''}${stderr ?? ''}`.replaceAll(url, '<TEST_DATABASE_URL>').slice(-2000);
    throw new Error(`prisma migrate deploy falhou no banco de teste:\n${detail}`, { cause: error });
  }
}
