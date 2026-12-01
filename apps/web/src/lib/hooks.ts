import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Pagination } from '../services/types';

interface ResourceState<T> {
  data?: T;
  error?: unknown;
  loading: boolean;
  updatedAt?: Date;
}

/**
 * Busca com cancelamento: mudar a chave ou recarregar aborta a requisição anterior
 * e respostas obsoletas nunca sobrescrevem as mais novas. Mantém o último dado
 * enquanto recarrega (sem piscar) e também após erro.
 */
export function useResource<T>(key: string, fetcher: (signal: AbortSignal) => Promise<T>) {
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });
  const [state, setState] = useState<ResourceState<T>>({ loading: true });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: undefined }));
    fetcherRef.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, updatedAt: new Date() });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState((s) => ({ ...s, error, loading: false }));
      },
    );
    return () => controller.abort();
  }, [key, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

export function useDebouncedValue<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Executa uma ação assíncrona uma única vez por vez (sem envio duplicado). */
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);

  const run = useCallback(async <T,>(fn: () => Promise<T>) => {
    if (busy.current) return { ok: false as const, error: undefined as unknown };
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      return { ok: true as const, value: await fn() };
    } catch (e) {
      setError(e);
      return { ok: false as const, error: e as unknown };
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);
  return { run, pending, error, clearError };
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | MF ServiceDesk`;
  }, [title]);
}

type Changes = Record<string, string | undefined>;

export function readPage(sp: URLSearchParams) {
  const n = Number(sp.get('page'));
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export function readEnum<T extends string>(sp: URLSearchParams, key: string, allowed: readonly T[]) {
  const value = sp.get(key);
  return allowed.find((item) => item === value);
}

export function readId(sp: URLSearchParams, key: string) {
  const n = Number(sp.get(key));
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

/** Filtros e página vivem na URL. Mudar qualquer filtro volta para a página 1. */
export function useListParams() {
  const [sp, setSearchParams] = useSearchParams();
  const update = useCallback(
    (changes: Changes, replace = false) =>
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!('page' in changes)) next.delete('page');
          for (const [key, value] of Object.entries(changes)) {
            if (value && !(key === 'page' && value === '1')) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace },
      ),
    [setSearchParams],
  );
  return [sp, update] as const;
}

/** Se a página atual passou da última, volta para a última página válida. */
export function useClampPage(
  pagination: Pagination | undefined,
  loading: boolean,
  page: number,
  update: (changes: Changes, replace?: boolean) => void,
) {
  useEffect(() => {
    if (!pagination || loading) return;
    const last = Math.max(pagination.totalPages, 1);
    if (page > last) update({ page: String(last) }, true);
  }, [pagination, loading, page]);
}
