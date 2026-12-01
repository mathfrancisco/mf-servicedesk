import { ApiError } from './api';

export function describeError(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Ocorreu um erro inesperado. Tente novamente.';
  switch (true) {
    case error.code === 'NETWORK_ERROR':
      return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
    case error.code === 'INVALID_CREDENTIALS':
      return 'E-mail ou senha inválidos.';
    case error.code === 'RATE_LIMITED':
      return 'Muitas tentativas em pouco tempo. Aguarde um momento e tente novamente.';
    case error.code === 'FORBIDDEN':
      return 'Você não tem permissão para realizar esta ação.';
    case error.status >= 500:
      return 'O servidor encontrou um erro. Tente novamente em instantes.';
    default:
      return error.message || 'Não foi possível concluir a operação.';
  }
}

export const requestIdOf = (error: unknown) =>
  error instanceof ApiError ? error.requestId : undefined;

export const isStatus = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status;

export const isCode = (error: unknown, code: string) =>
  error instanceof ApiError && error.code === code;
