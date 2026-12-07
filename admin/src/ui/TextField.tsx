import { useId, type InputHTMLAttributes } from 'react';

export function TextField({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="font-label text-xs font-bold uppercase tracking-wider text-on-surface-variant">{label}</span>
      <input
        id={id}
        {...rest}
        className="rounded-2xl bg-surface-container-low px-4 py-3 font-body text-sm text-on-surface outline-none focus:ring-2 focus:ring-secondary"
      />
    </label>
  );
}
