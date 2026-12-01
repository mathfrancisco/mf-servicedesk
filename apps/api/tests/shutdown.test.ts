import { afterEach, describe, expect, test, vi } from 'vitest';
import { createLogger } from '../src/shared/logger.js';
import { createShutdown } from '../src/shutdown.js';

afterEach(() => vi.useRealTimers());

function setup({ serverError = null, closeServer = true }: { serverError?: Error | null; closeServer?: boolean } = {}) {
  const lines: string[] = [];
  const calls: string[] = [];
  const exit = vi.fn();
  const server = {
    close: vi.fn((callback?: (error?: Error) => void) => {
      calls.push('server.close');
      if (closeServer) callback?.(serverError ?? undefined);
      return server as never;
    }),
    closeIdleConnections: vi.fn(() => calls.push('closeIdle')),
  };
  const closer = (name: string, error?: Error) => ({
    name,
    close: vi.fn(async () => {
      calls.push(name);
      if (error) throw error;
    }),
  });
  const logger = createLogger('debug', (line) => lines.push(line));
  return { lines, calls, exit, server, closer, logger };
}

describe('createShutdown', () => {
  test('stops accepting, closes idle connections, closes both clients and exits 0', async () => {
    const { server, closer, logger, exit, calls } = setup();
    const database = closer('database');
    const prisma = closer('prisma');
    await createShutdown({ server, closers: [database, prisma], logger, exit })();
    expect(calls).toEqual(['server.close', 'closeIdle', 'database', 'prisma']);
    expect(exit).toHaveBeenCalledExactlyOnceWith(0);
  });

  test('still closes the other client when one fails, exits 1 and logs only the error name', async () => {
    const { server, closer, logger, exit, lines } = setup();
    const prisma = closer('prisma');
    const failing = closer('database', Object.assign(new TypeError('mysql://root:hunter2@db/secret'), { code: 'X' }));
    await createShutdown({ server, closers: [failing, prisma], logger, exit })();
    expect(prisma.close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
    expect(lines.join('')).toContain('"errorName":"TypeError"');
    expect(lines.join('')).not.toMatch(/hunter2|secret/);
  });

  test('a server close error still closes the clients and exits 1', async () => {
    const { server, closer, logger, exit } = setup({ serverError: new Error('ERR_SERVER_NOT_RUNNING') });
    const database = closer('database');
    await createShutdown({ server, closers: [database], logger, exit })();
    expect(database.close).toHaveBeenCalled();
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });

  test('ignores repeated signals', async () => {
    const { server, closer, logger, exit } = setup();
    const database = closer('database');
    const shutdown = createShutdown({ server, closers: [database], logger, exit });
    await Promise.all([shutdown(), shutdown(), shutdown()]);
    await shutdown();
    expect(server.close).toHaveBeenCalledTimes(1);
    expect(database.close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  test('forces a non-zero exit when active requests never finish', async () => {
    vi.useFakeTimers();
    const { server, closer, logger, exit, lines } = setup({ closeServer: false });
    const shutdown = createShutdown({ server, closers: [closer('database')], logger, exit });
    void shutdown();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(exit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
    expect(lines.join('')).toContain('shutdown_timeout');
  });
});