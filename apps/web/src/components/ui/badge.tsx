import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold',
  {
    variants: {
      tone: {
        neutral: 'bg-slate-100 text-slate-800',
        info: 'bg-blue-100 text-blue-900',
        warning: 'bg-amber-100 text-amber-900',
        success: 'bg-emerald-100 text-emerald-900',
        danger: 'bg-red-100 text-red-900',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

type Props = ComponentProps<'span'> & VariantProps<typeof badgeVariants> & { glyph?: string };

/** O glifo reforça o significado além da cor; o texto sempre acompanha. */
export function Badge({ className, tone, glyph, children, ...props }: Props) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {glyph && <span aria-hidden="true">{glyph}</span>}
      {children}
    </span>
  );
}
