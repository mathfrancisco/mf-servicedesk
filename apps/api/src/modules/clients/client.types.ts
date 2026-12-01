export type ClientRecord = {
  id: number;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type ClientCreate = { name: string; company: string | null; email: string | null; phone: string | null };
export type ClientUpdate = Partial<ClientCreate & { active: boolean }>;
export type ClientListQuery = { page: number; limit: number; search?: string | undefined; active?: boolean | undefined };

export type ClientRepository = {
  list(query: ClientListQuery): Promise<{ items: ClientRecord[]; total: number }>;
  findById(id: number): Promise<ClientRecord | null>;
  create(data: ClientCreate): Promise<ClientRecord>;
  update(id: number, data: ClientUpdate): Promise<ClientRecord>;
};
