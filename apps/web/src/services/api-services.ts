import { request, requestData } from '../lib/api';
import type {
  Client,
  ClientInput,
  ClientQuery,
  DashboardStats,
  Paginated,
  Ticket,
  TicketInput,
  TicketQuery,
  TicketStatus,
  User,
} from './types';

export const login = (email: string, password: string) =>
  requestData<User>('/auth/login', { method: 'POST', body: { email, password } });
export const logout = () =>
  request<void>('/auth/logout', { method: 'POST', skipUnauthorized: true });
export const getMe = (signal?: AbortSignal) =>
  requestData<User>('/auth/me', { signal, skipUnauthorized: true });

export const getClients = (query: ClientQuery, signal?: AbortSignal) =>
  request<Paginated<Client>>('/clients', { query, signal });
export const getClient = (id: number, signal?: AbortSignal) =>
  requestData<Client>(`/clients/${id}`, { signal });
export const createClient = (body: ClientInput) =>
  requestData<Client>('/clients', { method: 'POST', body });
export const updateClient = (id: number, body: ClientInput) =>
  requestData<Client>(`/clients/${id}`, { method: 'PATCH', body });

export const getTickets = (query: TicketQuery, signal?: AbortSignal) =>
  request<Paginated<Ticket>>('/tickets', { query, signal });
export const getTicket = (id: number, signal?: AbortSignal) =>
  requestData<Ticket>(`/tickets/${id}`, { signal });
export const createTicket = (body: TicketInput) =>
  requestData<Ticket>('/tickets', { method: 'POST', body });
export const updateTicket = (id: number, body: TicketInput) =>
  requestData<Ticket>(`/tickets/${id}`, { method: 'PATCH', body });
export const updateTicketStatus = (id: number, status: TicketStatus) =>
  requestData<Ticket>(`/tickets/${id}/status`, { method: 'PATCH', body: { status } });

export const getDashboard = (signal?: AbortSignal) =>
  requestData<DashboardStats>('/dashboard', { signal });
