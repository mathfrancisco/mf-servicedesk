const levels = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 } as const;

export type LogLevel = keyof typeof levels;
export type Logger = { log(level: Exclude<LogLevel, 'silent'>, fields: Record<string, unknown>): void };

export const silentLogger: Logger = { log() {} };

export function parseLogLevel(value: string | undefined): LogLevel {
  if (value === undefined || value === '') return 'info';
  if (value in levels) return value as LogLevel;
  throw new Error('LOG_LEVEL deve ser debug, info, warn, error ou silent.');
}

export function createLogger(level: LogLevel, write: (line: string) => void = (line) => process.stdout.write(line)): Logger {
  return {
    log(entryLevel, fields) {
      if (levels[entryLevel] < levels[level]) return;
      write(`${JSON.stringify({ level: entryLevel, time: new Date().toISOString(), ...fields })}\n`);
    },
  };
}
