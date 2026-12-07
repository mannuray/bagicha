import { cx } from './cx';

/** A Material Symbols Outlined glyph. Decorative unless `label` is given. */
export function Icon({ name, label, className }: { name: string; label?: string; className?: string }) {
  return (
    <span
      className={cx('material-symbols-outlined select-none leading-none', className)}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    >
      {name}
    </span>
  );
}
