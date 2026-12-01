import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Field } from '../components/Field';
import { ErrorMessage, LiveRegion, LoadingState, Notice } from '../components/feedback';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { useAuth } from '../features/auth/AuthContext';
import { safeRedirect } from '../lib/format';
import { useAction, useDocumentTitle } from '../lib/hooks';
import { focusFirstInvalid, validateLogin, type Errors, type LoginValues } from '../lib/validation';

export function LoginPage() {
  useDocumentTitle('Entrar');
  const { status, expired, login } = useAuth();
  const location = useLocation();
  const from = safeRedirect((location.state as { from?: unknown } | null)?.from);
  const [values, setValues] = useState<LoginValues>({ email: '', password: '' });
  const [errors, setErrors] = useState<Errors<keyof LoginValues>>({});
  const action = useAction();
  const form = useRef<HTMLFormElement>(null);

  if (status === 'authenticated') return <Navigate to={from} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateLogin(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return focusFirstInvalid(form.current);
    await action.run(() => login(values.email.trim(), values.password));
  };

  return (
    <main className="grid min-h-screen place-items-center bg-canvas p-4">
      <Card className="w-full max-w-md p-6 sm:p-8">
        <p className="text-sm font-semibold text-muted">MF ServiceDesk</p>
        <h1 id="page-title" className="mb-1 text-2xl font-bold tracking-tight">
          Entrar
        </h1>
        <p className="mb-5 text-sm text-muted">Use o e-mail e a senha fornecidos pela administração.</p>
        {status === 'loading' ? (
          <LoadingState label="Verificando sessão…" />
        ) : (
          <form ref={form} onSubmit={submit} noValidate className="grid gap-4">
            <LiveRegion>
              {expired && <Notice>Sua sessão expirou. Entre novamente para continuar.</Notice>}
            </LiveRegion>
            <ErrorMessage error={action.error} />
            <Field id="email" label="E-mail" error={errors.email}>
              {(p) => (
                <Input
                  {...p}
                  type="email"
                  autoComplete="username"
                  value={values.email}
                  onChange={(e) => setValues({ ...values, email: e.target.value })}
                />
              )}
            </Field>
            <Field id="password" label="Senha" error={errors.password}>
              {(p) => (
                <Input
                  {...p}
                  type="password"
                  autoComplete="current-password"
                  value={values.password}
                  onChange={(e) => setValues({ ...values, password: e.target.value })}
                />
              )}
            </Field>
            <Button type="submit" disabled={action.pending}>
              {action.pending ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
        )}
      </Card>
    </main>
  );
}
