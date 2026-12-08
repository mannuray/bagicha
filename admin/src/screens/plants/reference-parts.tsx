import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { UsedBy } from '../../lib/reference-schemas';
import { humanize } from '../../lib/words';

/** A titled table in a card; with `viewable`, a last column holds each row's View button. */
export function Table({ label, columns, viewable = false, children }: { label: string; columns: string[]; viewable?: boolean; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-3xl bg-surface-container-lowest shadow-sm">
      <table aria-label={label} className="w-full text-left font-body text-sm text-on-surface">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col" className="px-4 py-3 font-label text-xs uppercase tracking-wider text-on-surface-variant">
                {c}
              </th>
            ))}
            {viewable && (
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">Open</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const CELL = 'px-4 py-3 align-top';

/** The crops using a method or care step, each linked to its page; a draft or retired one says so. */
export function UsedByLinks({ crops }: { crops: UsedBy[] }) {
  if (crops.length === 0) return <span className="text-on-surface-variant">—</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {crops.map((c) => (
        <Link
          key={`${c.kind}/${c.key}`}
          to={`/plants/${c.kind}/${encodeURIComponent(c.key)}`}
          className="rounded-full bg-surface-container px-2.5 py-0.5 font-label text-xs text-primary hover:bg-surface-container-high"
        >
          {c.status === 'APPROVED' ? c.name : `${c.name} (${STATUS_WORDS[c.status]})`}
        </Link>
      ))}
    </span>
  );
}

const STATUS_WORDS = { DRAFT: 'Draft', RETIRED: 'Retired' } as const;

export const CLIMATE_WORDS = { PLAINS: 'Plains', PENINSULAR: 'Peninsular', HILLS: 'Hills' } as const;

/** NORTH_INDIA → North India. */
export const regionName = (key: string) => humanize(key);
