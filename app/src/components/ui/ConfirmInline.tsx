'use client';

import { useEffect, useRef } from 'react';
import { Button } from './Button';
import type { ButtonVariant } from './styles';

/**
 * Inline confirmation that replaces window.confirm. It states the consequence, puts the keyboard
 * focus on Cancel (the safe choice) and Esc cancels. Render it where the action button was.
 */
export function ConfirmInline({
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  confirmVariant = 'danger',
  pending = false,
  pendingLabel,
  onConfirm,
  onCancel,
  className = '',
}: {
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmVariant?: ButtonVariant;
  pending?: boolean;
  pendingLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  className?: string;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  return (
    <div
      role="alertdialog"
      aria-label={message}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
      className={`flex flex-col gap-2 rounded-md border border-danger/60 bg-danger-bg p-3 ${className}`.trim()}
    >
      <p className="max-w-measure text-aux text-bone">{message}</p>
      <div className="flex flex-wrap gap-2">
        <button
          ref={cancelRef}
          type="button"
          onClick={onCancel}
          disabled={pending}
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-line-strong bg-slate px-4 py-2 text-aux font-semibold text-bone hover:bg-slate-hover disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <Button variant={confirmVariant} loading={pending} onClick={onConfirm}>
          {pending && pendingLabel ? pendingLabel : confirmLabel}
        </Button>
      </div>
    </div>
  );
}
