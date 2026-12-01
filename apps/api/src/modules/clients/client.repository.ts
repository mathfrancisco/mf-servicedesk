import type { Prisma, PrismaClient } from '@prisma/client';
import { escapeLike } from '../../shared/like.js';
import type { ClientRepository } from './client.types.js';

export function createPrismaClientRepository(prisma: PrismaClient): ClientRepository {
  return {
    async list({ page, limit, search, active }) {
      const where: Prisma.ClientWhereInput = {
        ...(search ? { name: { contains: escapeLike(search) } } : {}),
        ...(active === undefined ? {} : { active }),
      };
      const [total, items] = await prisma.$transaction([
        prisma.client.count({ where }),
        prisma.client.findMany({ where, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit }),
      ]);
      return { items, total };
    },
    findById: (id) => prisma.client.findUnique({ where: { id } }),
    create: (data) => prisma.client.create({ data }),
    update: (id, data) => prisma.client.update({ where: { id }, data }),
  };
}
