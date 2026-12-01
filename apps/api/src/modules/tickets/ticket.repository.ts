import type { Prisma, PrismaClient } from '@prisma/client';
import { escapeLike } from '../../shared/like.js';
import type { TicketCreateResult, TicketRepository } from './ticket.types.js';

const include = {
  client: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.TicketInclude;

type TicketRow = Prisma.TicketGetPayload<{ include: typeof include }>;

function toRecord({ createdBy, ...ticket }: TicketRow) {
  return {
    id: ticket.id,
    title: ticket.title,
    description: ticket.description,
    clientId: ticket.clientId,
    createdById: ticket.createdById,
    priority: ticket.priority,
    status: ticket.status,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    resolvedAt: ticket.resolvedAt,
    client: ticket.client,
    author: createdBy,
  };
}

export function createPrismaTicketRepository(prisma: PrismaClient): TicketRepository {
  async function findById(id: number) {
    const row = await prisma.ticket.findUnique({ where: { id }, include });
    return row ? toRecord(row) : null;
  }

  return {
    async list({ page, limit, status, priority, clientId, search }) {
      const where: Prisma.TicketWhereInput = {
        AND: [
          ...(status ? [{ status }] : []),
          ...(priority ? [{ priority }] : []),
          ...(clientId ? [{ clientId }] : []),
          ...(search ? [{ OR: [{ title: { contains: escapeLike(search.text) } }, ...(search.id ? [{ id: search.id }] : [])] }] : []),
        ],
      };
      const [total, rows] = await prisma.$transaction([
        prisma.ticket.count({ where }),
        prisma.ticket.findMany({ where, include, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit }),
      ]);
      return { items: rows.map(toRecord), total };
    },
    findById,
    create({ title, description, clientId, priority, createdById }) {
      return prisma.$transaction(async (tx): Promise<TicketCreateResult> => {
        // Row lock: a concurrent client inactivation either commits before this check or waits for this transaction.
        const [client] = await tx.$queryRaw<{ id: number; active: number | boolean | bigint }[]>`
          SELECT id, active FROM clients WHERE id = ${clientId} FOR UPDATE`;
        if (!client) return { rejected: 'CLIENT_NOT_FOUND' };
        if (!Number(client.active)) return { rejected: 'CLIENT_INACTIVE' };
        const row = await tx.ticket.create({ data: { title, description, clientId, priority, createdById }, include });
        return { ticket: toRecord(row) };
      });
    },
    async update(id, data) {
      return toRecord(await prisma.ticket.update({ where: { id }, data, include }));
    },
    async transition(id, from, to, resolvedAt) {
      const { count } = await prisma.ticket.updateMany({ where: { id, status: from }, data: { status: to, resolvedAt } });
      return count === 0 ? null : findById(id);
    },
  };
}
