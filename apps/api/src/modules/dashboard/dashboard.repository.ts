import type { PrismaClient } from '@prisma/client';
import type { DashboardRepository } from './dashboard.types.js';

type Row = Record<'total' | 'openCount' | 'inProgressCount' | 'resolvedCount' | 'lowCount' | 'mediumCount' | 'highCount', unknown> & { averageMicroseconds: unknown };

export function createPrismaDashboardRepository(prisma: PrismaClient): DashboardRepository {
  return {
    async getStats() {
      // A single statement reads one snapshot. Raw results arrive as BigInt/Decimal, so everything goes through Number().
      const [row] = await prisma.$queryRaw<Row[]>`
        SELECT
          CAST(COUNT(*) AS SIGNED) AS total,
          CAST(COALESCE(SUM(status = 'OPEN'), 0) AS SIGNED) AS openCount,
          CAST(COALESCE(SUM(status = 'IN_PROGRESS'), 0) AS SIGNED) AS inProgressCount,
          CAST(COALESCE(SUM(status = 'RESOLVED'), 0) AS SIGNED) AS resolvedCount,
          CAST(COALESCE(SUM(priority = 'LOW'), 0) AS SIGNED) AS lowCount,
          CAST(COALESCE(SUM(priority = 'MEDIUM'), 0) AS SIGNED) AS mediumCount,
          CAST(COALESCE(SUM(priority = 'HIGH'), 0) AS SIGNED) AS highCount,
          AVG(CASE WHEN status = 'RESOLVED' AND resolved_at IS NOT NULL
            THEN TIMESTAMPDIFF(MICROSECOND, created_at, resolved_at) END) AS averageMicroseconds
        FROM tickets`;
      return {
        total: Number(row!.total),
        byStatus: { OPEN: Number(row!.openCount), IN_PROGRESS: Number(row!.inProgressCount), RESOLVED: Number(row!.resolvedCount) },
        byPriority: { LOW: Number(row!.lowCount), MEDIUM: Number(row!.mediumCount), HIGH: Number(row!.highCount) },
        averageResolutionHours: row!.averageMicroseconds === null ? null : Number(row!.averageMicroseconds) / 3_600_000_000,
      };
    },
  };
}
