import type { ReactNode } from 'react';

/** A titled block on an entry page. */
export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-surface-container-lowest p-6 shadow-sm">
      <h2 className="font-headline text-lg font-bold text-on-surface">{title}</h2>
      {children}
    </section>
  );
}

export function Line({ children }: { children: ReactNode }) {
  return <p className="font-body text-sm text-on-surface">{children}</p>;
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
