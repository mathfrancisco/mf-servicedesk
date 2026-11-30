import { createApp } from './app.js';
import { createDatabaseHealth } from './config/database.js';
import { loadConfig } from './config/environment.js';

const config = loadConfig();
const database = createDatabaseHealth(config.databaseUrl);

const server = createApp({ database }).listen(config.port, () => {
  console.info(`MF ServiceDesk na porta ${config.port}`);
});

function shutdown() {
  server.close(async (error) => {
    await database.close();
    if (error) process.exitCode = 1;
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
