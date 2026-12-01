import { PriorityBadge } from '../../components/badges';
import { PRIORITIES, formatNumber } from '../../lib/format';
import type { Priority } from '../../services/types';

const bar: Record<Priority, string> = {
  HIGH: 'bg-red-600',
  MEDIUM: 'bg-amber-700',
  LOW: 'bg-emerald-700',
};

export function PriorityDistribution({ counts }: { counts: Record<Priority, number> }) {
  const sum = PRIORITIES.reduce((acc, p) => acc + counts[p], 0);
  return (
    <>
      <ul className="grid gap-4">
        {[...PRIORITIES].reverse().map((p) => {
          const pct = sum > 0 ? (counts[p] / sum) * 100 : 0;
          return (
            <li key={p} className="grid gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <PriorityBadge priority={p} />
                <p className="text-sm tabular">
                  <strong className="text-base">{counts[p]}</strong> chamados · {formatNumber(pct)}%
                </p>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                <div className={`h-full rounded-full ${bar[p]}`} style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      {sum === 0 && <p className="mt-3 text-sm text-muted">Nenhum chamado registrado para distribuir.</p>}
    </>
  );
}
