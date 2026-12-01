import type { DashboardRepository } from './dashboard.types.js';

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function createDashboardService(repository: DashboardRepository) {
  return {
    async get() {
      const { total, byStatus, byPriority, averageResolutionHours } = await repository.getStats();
      return {
        totalTickets: total,
        openTickets: byStatus.OPEN,
        inProgressTickets: byStatus.IN_PROGRESS,
        resolvedTickets: byStatus.RESOLVED,
        resolutionRate: total === 0 ? 0 : round2((byStatus.RESOLVED / total) * 100),
        averageResolutionHours: averageResolutionHours === null ? null : round2(averageResolutionHours),
        byPriority: { LOW: byPriority.LOW, MEDIUM: byPriority.MEDIUM, HIGH: byPriority.HIGH },
      };
    },
  };
}

export type DashboardService = ReturnType<typeof createDashboardService>;
