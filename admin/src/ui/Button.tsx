import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';

type Variant = 'primary' | 'quiet' | 'danger';

const STYLES: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary',
  quiet: 'bg-surface-container text-on-surface',
  danger: 'bg-error text-on-error',
};

export function Button({
  variant = 'primary',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 font-label text-sm font-bold disabled:opacity-50',
        STYLES[variant],
        className,
      )}
    />
  );
}
