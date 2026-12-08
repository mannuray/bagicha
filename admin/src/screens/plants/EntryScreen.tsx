import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import type { z } from 'zod';
import { useApi } from '../../lib/api-client';
import {
  adviceEntrySchema,
  catalogueEntrySchema,
  cropEntrySchema,
  type CropEntry as CropEntryValue,
  fruitTypeEntrySchema,
  perennialFlowerEntrySchema,
  seasonGuideEntrySchema,
} from '../../lib/catalogue-schemas';
import { ApiError } from '../../lib/errors';
import { messageFor } from '../../lib/messages';
import { queryKeys } from '../../lib/queries';
import { humanize } from '../../lib/words';
import { ErrorState, Icon, Loading, StatusBadge } from '../../ui';
import { CropEntry } from './entries/CropEntry';
import { FruitTypeEntry } from './entries/FruitTypeEntry';
import { AdviceEntry, PerennialFlowerEntry, SeasonGuideEntry } from './entries/OtherEntries';
import { Hi } from './entries/parts';
import { isKind, KINDS, type CatalogueKind } from './kinds';

interface KindView {
  /** What one entry of this kind is called, above its name. */
  noun: string;
  schema: z.ZodType;
  title: (entry: never, key: string) => string;
  /** Words under the name, such as the Hindi and scientific names. */
  subtitle?: (entry: never) => ReactNode;
  render: (entry: never) => ReactNode;
}

const cropSubtitle = (e: CropEntryValue) => (
  <>
    {e.hi?.name && <Hi>{e.hi.name}</Hi>}
    <i className="font-body text-on-surface-variant">{e.scientific_name}</i>
  </>
);

/** How each kind is checked, titled and laid out. */
const VIEWS: Record<CatalogueKind, KindView> = {
  crops: { noun: 'Vegetable', schema: cropEntrySchema, title: (e: CropEntryValue) => e.name, subtitle: cropSubtitle, render: (e) => <CropEntry crop={e} /> },
  flowers: { noun: 'Seasonal flower', schema: cropEntrySchema, title: (e: CropEntryValue) => e.name, subtitle: cropSubtitle, render: (e) => <CropEntry crop={e} /> },
  'fruit-types': {
    noun: 'Fruit tree',
    schema: fruitTypeEntrySchema,
    title: (e: z.infer<typeof fruitTypeEntrySchema>, key) => e.varieties.find((v) => v.key === key)?.display_name ?? key,
    render: (e) => <FruitTypeEntry fruit={e} />,
  },
  'perennial-flowers': {
    noun: 'Perennial flower',
    schema: perennialFlowerEntrySchema,
    title: (e: { name: string }) => e.name,
    subtitle: (e: { hi?: { name?: string } | null }) => (e.hi?.name ? <Hi>{e.hi.name}</Hi> : null),
    render: (e) => <PerennialFlowerEntry flower={e} />,
  },
  'season-guide': { noun: 'Season tips', schema: seasonGuideEntrySchema, title: (_e, key) => humanize(key), render: (e) => <SeasonGuideEntry guide={e} /> },
  advice: { noun: 'Advice', schema: adviceEntrySchema, title: (_e, key) => key, render: (e) => <AdviceEntry advice={e} /> },
};

/** One catalogue entry, laid out for reading. Read-only. */
export function EntryScreen() {
  const params = useParams();
  if (!isKind(params.kind)) return <ErrorState message="No such catalogue entry" />;
  return <Entry kind={params.kind} entryKey={params.key ?? ''} />;
}

function Entry({ kind, entryKey: key }: { kind: CatalogueKind; entryKey: string }) {
  const api = useApi();
  const view = VIEWS[kind];
  const entry = useQuery({
    queryKey: queryKeys.catalogueEntry(kind, key),
    queryFn: async () => {
      const head = await api.get(`/admin/catalogue/${kind}/${encodeURIComponent(key)}`, catalogueEntrySchema);
      if (!head.readable) return head;
      const parsed = view.schema.safeParse(head.entry);
      if (!parsed.success) throw new ApiError(200, 'CONTRACT_MISMATCH', 'Unexpected catalogue entry');
      return { ...head, entry: parsed.data };
    },
  });
  const notFound = entry.error instanceof ApiError && entry.error.status === 404;
  const label = KINDS.find((k) => k.kind === kind)!.label;
  return (
    <section className="flex flex-col gap-6">
      <Link to={`/plants?kind=${kind}`} className="flex items-center gap-1 font-label text-sm text-on-surface-variant">
        <Icon name="arrow_back" className="text-[18px]" />
        {label}
      </Link>
      {entry.isPending && <Loading />}
      {notFound && <ErrorState message="No such catalogue entry" />}
      {entry.isError && !notFound && <ErrorState message={messageFor(entry.error)} onRetry={() => void entry.refetch()} />}
      {entry.data && (
        <>
          <header className="flex flex-col gap-2 rounded-3xl bg-primary-fixed/50 p-6">
            <span className="font-label text-xs font-bold uppercase tracking-wider text-on-surface-variant">{view.noun}</span>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-headline text-3xl font-bold text-primary">
                {entry.data.readable ? view.title(entry.data.entry as never, key) : key}
              </h1>
              <StatusBadge status={entry.data.status} />
            </div>
            {entry.data.readable && view.subtitle && (
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-base">{view.subtitle(entry.data.entry as never)}</div>
            )}
          </header>
          {entry.data.status === 'DRAFT' && (
            <p className="rounded-2xl bg-tertiary-container px-4 py-3 font-body text-sm text-on-tertiary-container">
              Draft — not shown to gardeners yet
            </p>
          )}
          {entry.data.readable ? (
            view.render(entry.data.entry as never)
          ) : (
            <div role="alert" className="flex flex-col gap-2 rounded-3xl bg-error-container p-6 text-on-error-container">
              <p className="font-label text-sm font-bold">Can't be read</p>
              <ul className="list-disc pl-5 font-body text-sm">
                {entry.data.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
