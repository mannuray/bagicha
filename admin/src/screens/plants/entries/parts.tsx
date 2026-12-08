import type { ReactNode } from 'react';
import { cx } from '../../../ui';

/** A titled card on an entry page. */
export function Block({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cx('flex min-w-0 flex-col gap-4 rounded-3xl bg-surface-container-lowest p-6 shadow-sm', className)}>
      <h2 className="font-headline text-lg font-bold text-on-surface">{title}</h2>
      {children}
    </section>
  );
}

export function Line({ children }: { children: ReactNode }) {
  return <p className="font-body text-sm text-on-surface">{children}</p>;
}

/** Hindi wording, marked as Hindi and set a little softer than the English beside it. */
export function Hi({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span lang="hi" className={cx('font-body text-on-surface-variant', className)}>
      {children}
    </span>
  );
}

/** One key number: the value large, its label under it. */
export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1 rounded-2xl bg-primary-fixed/60 px-4 py-3">
      <span className="font-headline text-xl font-bold text-primary">{value}</span>
      <span className="font-label text-xs text-on-surface-variant">{label}</span>
    </div>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{children}</div>;
}

/** Label-and-value rows. */
export function Facts({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-3">{children}</dl>;
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="font-label text-xs font-bold uppercase tracking-wider text-on-surface-variant">{label}</dt>
      <dd className="flex min-w-0 flex-col gap-0.5 font-body text-sm text-on-surface">{children}</dd>
    </>
  );
}

export function Chips({ words }: { words: string[] }) {
  if (words.length === 0) return <span>—</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {words.map((w) => (
        <span key={w} className="rounded-full bg-surface-container px-2.5 py-0.5 font-label text-xs text-on-surface">
          {w}
        </span>
      ))}
    </span>
  );
}

/** Main column and a narrower side column on wide screens; stacked otherwise. */
export function Columns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">{main}</div>
      <div className="flex min-w-0 flex-col gap-6">{side}</div>
    </div>
  );
}

export function Notes({ notes }: { notes?: string | null }) {
  if (!notes) return null;
  return (
    <Block title="Source notes">
      <p className="whitespace-pre-line font-body text-sm text-on-surface-variant">{notes}</p>
    </Block>
  );
}

export const GROUPS = [
  { key: 'PLAINS', label: 'Plains' },
  { key: 'PENINSULAR', label: 'Peninsular' },
  { key: 'HILLS', label: 'Hills' },
] as const;
