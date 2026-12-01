import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';

const control =
  'min-h-11 w-full rounded-md border border-secondary bg-surface px-3 py-2 text-base text-primary placeholder:text-muted aria-[invalid=true]:border-danger-ink aria-[invalid=true]:border-2 disabled:opacity-60 sm:text-sm';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(control, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(control, 'min-h-32 resize-y', className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(control, className)} {...props} />;
}
