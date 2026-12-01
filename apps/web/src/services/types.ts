export type Role = 'ADMIN' | 'SUPPORT';
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface Client {
  id: number;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Ticket {
  id: number;
  title: string;
  description: string;
  clientId: number;
  createdBy: number;
  priority: Priority;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  client: { id: number; name: string };
  author: { id: number; name: string };
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  pagination: Pagination;
}

export interface DashboardStats {
  totalTickets: number;
  openTickets: number;
  inProgressTickets: number;
  resolvedTickets: number;
  resolutionRate: number;
  averageResolutionHours: number | null;
  byPriority: Record<Priority, number>;
}

export type ClientInput = {
  name?: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  active?: boolean;
};

export type TicketInput = {
  title?: string;
  description?: string;
  clientId?: number;
  priority?: Priority;
};

export type ClientQuery = { page: number; limit: number; search?: string; active?: 'true' | 'false' };
export type TicketQuery = {
  page: number;
  limit: number;
  search?: string;
  status?: TicketStatus;
  priority?: Priority;
  clientId?: number;
};
