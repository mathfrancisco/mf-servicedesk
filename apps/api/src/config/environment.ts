export type AppConfig = {
  databaseUrl: string;
  port: number;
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

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    databaseUrl: requireDatabaseUrl(environment.DATABASE_URL),
    port: parsePort(environment.PORT),
  };
}
