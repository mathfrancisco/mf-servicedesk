import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Notice } from '../components/feedback';
import { describeError } from '../lib/errors';
import { Button } from '../components/ui/button';
import { useAction } from '../lib/hooks';
import { ROLE_LABEL } from '../lib/format';
import { cn } from '../lib/utils';
import { useAuth } from '../features/auth/AuthContext';

const links = [
  { to: '/dashboard', label: 'Painel' },
  { to: '/clients', label: 'Clientes' },
  { to: '/tickets', label: 'Chamados' },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const lastPath = useRef(location.pathname);
  const exit = useAction();

  // Após navegar para outra rota, o foco vai para o título da página.
  useEffect(() => {
    if (lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    setOpen(false);
    document.getElementById('page-title')?.focus();
  }, [location.pathname]);

  const skip = (event: MouseEvent) => {
    event.preventDefault();
    document.getElementById('conteudo')?.focus();
  };

  return (
    <div className="min-h-screen lg:flex">
      <a
        href="#conteudo"
        onClick={skip}
        className="sr-only z-50 rounded-md bg-surface px-4 py-2 font-semibold text-primary focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Ir para o conteúdo principal
      </a>

      <header className="on-dark flex items-center justify-between bg-primary px-4 py-2 text-white lg:hidden">
        <span className="font-bold tracking-tight">MF ServiceDesk</span>
        <Button
          ref={menuButton}
          variant="ghost"
          className="text-white hover:bg-slate-700"
          aria-expanded={open}
          aria-controls="menu-principal"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Fechar menu' : 'Menu'}
        </Button>
      </header>

      <aside
        id="menu-principal"
        aria-label="Menu principal"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            setOpen(false);
            menuButton.current?.focus();
          }
        }}
        className={cn(
          'on-dark flex-col gap-6 bg-primary p-4 text-slate-200 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0',
          open ? 'flex' : 'hidden',
        )}
      >
        <p className="hidden text-lg font-bold tracking-tight text-white lg:block">MF ServiceDesk</p>
        <nav aria-label="Principal" className="grid gap-1">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center rounded-md px-3 font-medium no-underline hover:bg-slate-700 hover:text-white',
                  isActive ? 'bg-slate-700 text-white' : 'text-slate-200',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto grid gap-2 border-t border-slate-600 pt-4 text-sm">
          <p className="font-semibold text-white">{user?.name}</p>
          <p>{user ? ROLE_LABEL[user.role] : ''}</p>
          <Button
            variant="secondary"
            disabled={exit.pending}
            onClick={async () => {
              exit.clearError();
              await exit.run(logout);
            }}
          >
            {exit.pending ? 'Saindo…' : 'Sair'}
          </Button>
        </div>
      </aside>

      <main id="conteudo" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-6xl flex-1 p-4 focus:outline-none sm:p-6">
        {exit.error ? (
          <Notice tone="error" className="mb-4">
            Não foi possível encerrar a sessão; você continua conectado. {describeError(exit.error)}
          </Notice>
        ) : null}
        <Outlet />
      </main>
    </div>
  );
}
