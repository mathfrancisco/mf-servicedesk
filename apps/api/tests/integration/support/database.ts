import { PrismaClient } from '@prisma/client';
import { createConnection, type Connection } from 'mysql2/promise';
import { toMysqlOptions } from '../../../src/config/database.js';
import { guardTestDatabaseUrl } from './guard.js';

/** Guarded URL; throws before anything connects. */
export const testDatabaseUrl = () => guardTestDatabaseUrl();

export function databaseName() {
  return decodeURIComponent(new URL(testDatabaseUrl()).pathname.slice(1));
}

export function createTestPrisma() {
  return new PrismaClient({ datasourceUrl: testDatabaseUrl(), log: [] });
}

/** Plain mysql2 connection (same credentials) for lock holders, raw SQL checks and performance_schema. */
export async function openRawConnection(): Promise<Connection> {
  const { uri } = toMysqlOptions(testDatabaseUrl(), { requireVerifiedTls: false });
  return createConnection({ uri, timezone: 'Z', dateStrings: true });
}

/** Deletes every row in foreign-key order and restarts the ids, so fixtures have predictable protocol numbers. */
export async function resetDatabase(prisma: PrismaClient) {
  testDatabaseUrl();
  const [connected] = await prisma.$queryRaw<{ name: string }[]>`SELECT DATABASE() AS name`;
  if (!connected?.name.endsWith('_integration_test')) throw new Error('resetDatabase: conectado a um banco que não é de teste; abortado.');
  await prisma.ticket.deleteMany();
  await prisma.client.deleteMany();
  await prisma.user.deleteMany();
  await prisma.$executeRawUnsafe('ALTER TABLE tickets AUTO_INCREMENT = 1');
  await prisma.$executeRawUnsafe('ALTER TABLE clients AUTO_INCREMENT = 1');
  await prisma.$executeRawUnsafe('ALTER TABLE users AUTO_INCREMENT = 1');
}
