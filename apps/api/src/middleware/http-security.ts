import { randomUUID } from 'node:crypto';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import helmet from 'helmet';
import { AppError } from '../shared/errors.js';
import type { Logger } from '../shared/logger.js';

export function requestId(): RequestHandler {
  return (request, response, next) => {
    request.requestId = randomUUID();
    response.setHeader('X-Request-Id', request.requestId);
    next();
  };
}

// One JSON line per request: never logs query string, headers, cookies or bodies.
export function requestLogger(logger: Logger): RequestHandler {
  return (request, response, next) => {
    const startedAt = process.hrtime.bigint();
    response.on('finish', () => {
      const statusCode = response.statusCode;
      logger.log(statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info', {
        requestId: request.requestId,
        method: request.method,
        path: request.originalUrl.split('?')[0],
        statusCode,
        durationMs: Math.round(Number(process.hrtime.bigint() - startedAt) / 10_000) / 100,
      });
    });
    next();
  };
}

export function requireAllowedOrigin(appOrigin: string | undefined): RequestHandler {
  return (request, response, next) => {
    if (!appOrigin || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
      next();
      return;
    }
    const origin = request.get('Origin');
    if (origin && origin !== appOrigin) {
      response.status(403).json({ error: { code: 'INVALID_ORIGIN', message: 'Origem não permitida.', requestId: request.requestId } });
      return;
    }
    next();
  };
}

export const securityHeaders = helmet({ crossOriginResourcePolicy: { policy: 'same-origin' } });

export const notFound: RequestHandler = (request, response) => {
  response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Rota não encontrada.', requestId: request.requestId } });
};

function describeError(error: unknown) {
  if (error instanceof AppError) return { status: error.status, code: error.code, message: error.message };
  const { type, status } = (typeof error === 'object' && error !== null ? error : {}) as { type?: unknown; status?: unknown };
  if (type === 'entity.too.large') return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Corpo da requisição muito grande.' };
  if (type === 'entity.parse.failed') return { status: 400, code: 'INVALID_JSON', message: 'JSON inválido.' };
  if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 500) {
    return { status, code: 'BAD_REQUEST', message: 'Requisição inválida.' };
  }
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' };
}

function safeErrorFields(error: unknown) {
  const { name, code } = (typeof error === 'object' && error !== null ? error : {}) as { name?: unknown; code?: unknown };
  return {
    errorName: typeof name === 'string' && /^\w{1,60}$/.test(name) ? name : 'UnknownError',
    ...(typeof code === 'string' && /^[A-Z0-9_]{1,40}$/.test(code) ? { errorCode: code } : {}),
  };
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error, request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    const { status, code, message } = describeError(error);
    if (status >= 500) logger.log('error', { event: 'unhandled_error', requestId: request.requestId, ...safeErrorFields(error) });
    response.status(status).json({ error: { code, message, requestId: request.requestId } });
  };
}
