import type { ReactNode } from 'react';
import { useDocumentTitle } from '../lib/hooks';

export function PageHeader({ title, description, actions, documentTitle }: { title: string; description?: string; actions?: ReactNode; documentTitle?: string }) {
  useDocumentTitle(documentTitle ?? title);
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 id="page-title" tabIndex={-1} className="text-2xl font-bold tracking-tight focus:outline-none sm:text-3xl">
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
