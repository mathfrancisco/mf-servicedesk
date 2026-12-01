import { maxSessionSeconds, parseDurationSeconds } from '../shared/duration.js';
import { parseLogLevel, type LogLevel } from '../shared/logger.js';

export type AppConfig = {
  databaseUrl: string;
  port: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  appOrigin: string;
  cookieSecure: boolean;
  /** Same decision as cookieSecure: production or an https APP_ORIGIN must use verified TLS to the database. */
  requireVerifiedTls: boolean;
  logLevel: LogLevel;
};

function requireDatabaseUrl(value: string | undefined) {
  if (!value) {
    throw new Error('DATABASE_URL deve estar definida.');
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('DATABASE_URL deve ser uma URL MySQL válida.');
  }

  const port = Number(url.port);
  if (
    url.protocol !== 'mysql:' ||
    !url.hostname ||
    !url.port ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !url.pathname.slice(1) ||
    !url.username ||
    !url.password
  ) {
    throw new Error('DATABASE_URL deve informar protocolo mysql, usuário, senha, host, porta e banco.');
  }

  return value;
}

function parsePort(value: string | undefined) {
  const port = Number(value ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT deve ser um inteiro de 1 a 65535.');
  }

  return port;
}

function requireJwtSecret(value: string | undefined) {
  if (!value || value.length < 32) {
    throw new Error('JWT_SECRET deve ter pelo menos 32 caracteres.');
  }
  return value;
}

function requireOrigin(value: string | undefined) {
  if (!value) throw new Error('APP_ORIGIN deve estar definida.');
  try {
    const origin = new URL(value);
    if (origin.origin !== value || !['http:', 'https:'].includes(origin.protocol)) throw new Error();
    return origin.origin;
  } catch {
    throw new Error('APP_ORIGIN deve ser uma origem HTTP(S) válida.');
  }
}

function requireSessionDuration(value: string | undefined) {
  const duration = value || '8h';
  const seconds = parseDurationSeconds(duration);
  if (seconds === null || seconds > maxSessionSeconds) {
    throw new Error('JWT_EXPIRES_IN deve ser um inteiro positivo seguido de s, m, h ou d, com no máximo 8h (exemplo: 8h).');
  }
  return duration;
}

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  const databaseUrl = requireDatabaseUrl(environment.DATABASE_URL);
  const port = parsePort(environment.PORT);
  const jwtSecret = requireJwtSecret(environment.JWT_SECRET);
  const jwtExpiresIn = requireSessionDuration(environment.JWT_EXPIRES_IN);
  const appOrigin = requireOrigin(environment.APP_ORIGIN);
  const production = environment.NODE_ENV === 'production';
  if (production && appOrigin.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(appOrigin)) {
    throw new Error('APP_ORIGIN deve usar https:// em produção (http:// só é aceito para localhost ou 127.0.0.1).');
  }
  const secure = production || appOrigin.startsWith('https://');

  return {
    databaseUrl,
    port,
    jwtSecret,
    jwtExpiresIn,
    appOrigin,
    cookieSecure: secure,
    requireVerifiedTls: secure,
    logLevel: parseLogLevel(environment.LOG_LEVEL),
  };
}
