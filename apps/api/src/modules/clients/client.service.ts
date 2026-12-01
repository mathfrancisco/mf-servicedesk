import { clientNotFound } from '../../shared/errors.js';
import type { ClientListQuery, ClientRepository } from './client.types.js';
import type { z } from 'zod';
import type { createClientSchema, updateClientSchema } from './client.schema.js';

export function createClientService(repository: ClientRepository) {
  async function get(id: number) {
    const client = await repository.findById(id);
    if (!client) throw clientNotFound();
    return client;
  }

  return {
    list: (query: ClientListQuery) => repository.list(query),
    get,
    create: (input: z.output<typeof createClientSchema>) =>
      repository.create({ name: input.name, company: input.company ?? null, email: input.email ?? null, phone: input.phone ?? null }),
    async update(id: number, input: z.output<typeof updateClientSchema>) {
      await get(id);
      return repository.update(id, input);
    },
  };
}

export type ClientService = ReturnType<typeof createClientService>;
