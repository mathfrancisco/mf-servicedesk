import type { ReactNode } from 'react';
import { describeError, requestIdOf } from '../lib/errors';
import { cn } from '../lib/utils';
import { Button } from './ui/button';

const tones = {
  info: 'border-accent bg-blue-50 text-blue-950',
  success: 'border-success-ink bg-emerald-50 text-emerald-950',
  error: 'border-danger-ink bg-red-50 text-red-950',
};

export function Notice({ tone = 'info', children, className }: { tone?: keyof typeof tones; children: ReactNode; className?: string }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cn('rounded-md border-l-4 px-4 py-3 text-sm', tones[tone], className)}
    >
      {children}
    </div>
  );
}

/** Região sempre presente, para que leitores de tela anunciem mensagens inseridas depois. */
export function LiveRegion({ children }: { children?: ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      {children}
    </div>
  );
}

export function ErrorMessage({ error, className }: { error: unknown; className?: string }) {
  if (!error) return null;
  return (
    <Notice tone="error" className={className}>
      {describeError(error)}
    </Notice>
  );
}

export function LoadingState({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-10 text-muted">
      <span className="spinner" aria-hidden="true" />
      {label}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = 'Não foi possível carregar os dados' }: { error: unknown; onRetry: () => void; title?: string }) {
  const requestId = requestIdOf(error);
  return (
    <div role="alert" className="grid justify-items-start gap-3 rounded-md border border-danger-ink bg-red-50 p-4 text-red-950">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-sm">{describeError(error)}</p>
      {requestId && <p className="text-xs">Referência do erro: {requestId}</p>}
      <Button variant="secondary" onClick={onRetry}>
        Tentar novamente
      </Button>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-10 text-center">
      <h2 className="text-base font-semibold">{title}</h2>
      {children && <div className="text-sm text-muted">{children}</div>}
    </div>
  );
}
