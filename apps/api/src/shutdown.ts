import type { Server } from 'node:http';
import type { Logger } from './shared/logger.js';

export function createShutdown({ server, closers, logger, exit, timeoutMs = 10_000 }: {
  server: Pick<Server, 'close' | 'closeIdleConnections'>;
  closers: { name: string; close: () => Promise<unknown> }[];
  logger: Logger;
  exit: (code: number) => void;
  timeoutMs?: number;
}) {
  let started = false;
  const safeName = (error: unknown) => (error instanceof Error && /^\w{1,60}$/.test(error.name) ? error.name : 'UnknownError');

  return async function shutdown(): Promise<void> {
    if (started) return;
    started = true;
    const timer = setTimeout(() => {
      logger.log('error', { event: 'shutdown_timeout' });
      exit(1);
    }, timeoutMs);
    timer.unref();

    let code = 0;
    const serverClosed = new Promise<void>((resolve) => {
      server.close((error) => {
        if (error) {
          code = 1;
          logger.log('error', { event: 'shutdown_error', target: 'server', errorName: safeName(error) });
        }
        resolve();
      });
    });
    server.closeIdleConnections();
    await serverClosed;

    const results = await Promise.allSettled(closers.map((closer) => closer.close()));
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        code = 1;
        logger.log('error', { event: 'shutdown_error', target: closers[index]!.name, errorName: safeName(result.reason) });
      }
    });
    clearTimeout(timer);
    exit(code);
  };
}