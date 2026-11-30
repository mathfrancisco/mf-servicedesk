import { createApp } from './app.js';

const port = Number(process.env.PORT ?? '3000');

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT deve ser um inteiro de 1 a 65535.');
}

const server = createApp().listen(port, () => {
  console.info(`MF ServiceDesk na porta ${port}`);
});

function shutdown() {
  server.close((error) => {
    if (error) process.exitCode = 1;
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
