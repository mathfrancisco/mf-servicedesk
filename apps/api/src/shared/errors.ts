export class AppError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'AppError';
  }
}

export const validationError = () => new AppError(400, 'VALIDATION_ERROR', 'Dados de entrada inválidos.');
export const clientNotFound = () => new AppError(404, 'CLIENT_NOT_FOUND', 'Cliente não encontrado.');
export const ticketNotFound = () => new AppError(404, 'TICKET_NOT_FOUND', 'Chamado não encontrado.');
export const clientInactive = () => new AppError(409, 'CLIENT_INACTIVE', 'Cliente inativo não pode receber novos chamados.');
export const invalidStatusTransition = () => new AppError(409, 'INVALID_STATUS_TRANSITION', 'Transição de status não permitida.');
export const statusConflict = () => new AppError(409, 'STATUS_CONFLICT', 'O status do chamado foi alterado por outra operação.');
