import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { createDatabaseHealth } from './config/database.js';
import { loadConfig } from './config/environment.js';
import { createPrismaDependencies } from './dependencies.js';
import { createLogger } from './shared/logger.js';
import { createShutdown } from './shutdown.js';

const config = loadConfig();
const logger = createLogger(config.logLevel);
const database = createDatabaseHealth(config.databaseUrl, { requireVerifiedTls: config.requireVerifiedTls });
const prisma = new PrismaClient();

const server = createApp({
  database,
  ...createPrismaDependencies(prisma),
  logger,
  auth: {
    jwtSecret: config.jwtSecret,
    jwtExpiresIn: config.jwtExpiresIn,
    appOrigin: config.appOrigin,
    cookieSecure: config.cookieSecure,
  },
}).listen(config.port, () => {
  console.info(`MF ServiceDesk na porta ${config.port}`);
});

const shutdown = createShutdown({
  server,
  closers: [
    { name: 'database', close: () => database.close() },
    { name: 'prisma', close: () => prisma.$disconnect() },
  ],
  logger,
  exit: (code) => process.exit(code),
});

process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
