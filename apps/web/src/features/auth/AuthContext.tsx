import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, setUnauthorizedHandler } from '../../lib/api';
import { getMe, login as loginRequest, logout as logoutRequest } from '../../services/api-services';
import type { User } from '../../services/types';

interface AuthState {
  status: 'loading' | 'authenticated' | 'anonymous' | 'error';
  user: User | null;
  error?: unknown;
  /** true quando a sessão caiu com o usuário logado (401 fora do login). */
  expired: boolean;
  /** true após logout explícito: o próximo login não deve voltar à página anterior. */
  loggedOut?: boolean;
}

interface AuthValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  /** Rejeita se o logout falhar por motivo diferente de 401 (cookie ainda válido). */
  logout: () => Promise<void>;
  retry: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);
const anonymous: AuthState = { status: 'anonymous', user: null, expired: false };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null, expired: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => (s.status === 'authenticated' ? s : { status: 'loading', user: null, expired: false }));
    getMe(controller.signal).then(
      (user) => !controller.signal.aborted && setState({ status: 'authenticated', user, expired: false }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        // Só um 401 significa "sem sessão"; rede ou 5xx não deslogam o usuário.
        if (error instanceof ApiError && error.status === 401) setState(anonymous);
        else setState({ status: 'error', user: null, error, expired: false });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    setUnauthorizedHandler(() =>
      setState((s) => (s.status === 'authenticated' ? { status: 'anonymous', user: null, expired: true } : s)),
    );
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const user = await loginRequest(email, password);
    setState({ status: 'authenticated', user, expired: false });
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    }
    setState({ ...anonymous, loggedOut: true });
  }, []);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const value = useMemo(() => ({ ...state, login, logout, retry }), [state, login, logout, retry]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa de AuthProvider.');
  return ctx;
}
