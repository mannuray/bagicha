import { useState, type ReactNode } from 'react';
import { Button } from './Button';

/** A button that asks "Are you sure?" in the page before acting. No browser dialogs. */
export function ConfirmButton({
  children,
  onConfirm,
  variant = 'quiet',
  disabled,
}: {
  children: ReactNode;
  onConfirm: () => void;
  variant?: 'primary' | 'quiet' | 'danger';
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button variant={variant} disabled={disabled} onClick={() => setAsking(true)}>
        {children}
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirm">
      <span className="font-body text-sm text-on-surface">Are you sure?</span>
      <Button
        variant={variant === 'quiet' ? 'primary' : variant}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        Confirm
      </Button>
      <Button variant="quiet" onClick={() => setAsking(false)}>
        Cancel
      </Button>
    </div>
  );
}
