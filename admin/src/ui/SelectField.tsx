import { useId, type SelectHTMLAttributes } from 'react';

export function SelectField({
  label,
  options,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: ReadonlyArray<{ value: string; label: string }> }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="font-label text-xs font-bold uppercase tracking-wider text-on-surface-variant">{label}</span>
      <select
        id={id}
        {...rest}
        className="rounded-2xl bg-surface-container-low px-4 py-3 font-body text-sm text-on-surface outline-none focus:ring-2 focus:ring-secondary"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
