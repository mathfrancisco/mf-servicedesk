import { useRef } from 'react';
import { describeError } from '../lib/errors';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from './ui/alert-dialog';
import { Button } from './ui/button';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  variant?: 'primary' | 'danger';
  pending: boolean;
  error: unknown;
  onConfirm: () => void;
}

/** O diálogo só fecha quando o chamador decide (após sucesso); erros ficam visíveis nele. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, variant = 'primary', pending, error, onConfirm }: Props) {
  // Sem AlertDialogTrigger o Radix não sabe para onde devolver o foco: guardamos o elemento
  // que abriu o diálogo (capturado antes de o foco entrar nele).
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const dismissed = useRef(false);
  if (open && !wasOpen.current && document.activeElement instanceof HTMLElement) {
    opener.current = document.activeElement;
    dismissed.current = false;
  }
  wasOpen.current = open;

  const restoreFocus = (event: Event) => {
    event.preventDefault();
    const el = opener.current;
    // Cancelar/Esc: volta ao botão de origem. Após confirmar, ele pode ter sumido ou
    // mudado de função; o título da página sempre existe.
    const target =
      dismissed.current && el?.isConnected && !(el as HTMLButtonElement).disabled
        ? el
        : document.getElementById('page-title');
    target?.focus();
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (!next) dismissed.current = true;
        onOpenChange(next);
      }}
    >
      <AlertDialogContent onCloseAutoFocus={restoreFocus}>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
        {error ? (
          <p role="alert" className="text-sm font-medium text-danger-ink">
            {describeError(error)}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="secondary" disabled={pending}>
              Cancelar
            </Button>
          </AlertDialogCancel>
          <Button variant={variant} disabled={pending} onClick={onConfirm}>
            {pending ? 'Aguarde…' : confirmLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
