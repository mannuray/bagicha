import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { useApi } from '../../lib/api-client';
import { messageFor } from '../../lib/messages';
import { queryKeys } from '../../lib/queries';
import { careStepRowSchema, methodRowSchema, regionRowSchema } from '../../lib/reference-schemas';
import { ErrorState, Loading, StatusBadge, ViewLink, cx } from '../../ui';
import { JOURNEY_WORDS } from './kinds';
import { PlantsTabs } from './PlantsTabs';
import { CELL, CLIMATE_WORDS, Table, UsedByLinks, regionName } from './reference-parts';

const LISTS = [
  { list: 'regions', label: 'Regions' },
  { list: 'methods', label: 'Growing methods' },
  { list: 'care-steps', label: 'Care steps' },
] as const;
type ListName = (typeof LISTS)[number]['list'];

const listFrom = (value: string | null): ListName => LISTS.find((l) => l.list === value)?.list ?? 'regions';

const UNREADABLE = <span className="text-error">Can't be read</span>;

/** Loads one list and shows loading and error states around it. */
function useList<T>(key: readonly unknown[], path: string, item: z.ZodType<T>) {
  const api = useApi();
  return useQuery({ queryKey: key, queryFn: () => api.get(path, z.array(item)) });
}

function States({ query }: { query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown } }) {
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState message={messageFor(query.error)} onRetry={() => void query.refetch()} />;
  return null;
}

function Regions() {
  const regions = useList(queryKeys.referenceRegions, '/admin/reference/regions', regionRowSchema);
  if (!regions.data) return <States query={regions} />;
  return (
    <Table label="Regions" columns={['Region', 'Climate group', 'States', 'Districts', 'Gardeners']}>
      {regions.data.map((r) => (
        <tr key={r.key} className="border-t border-outline-variant/40">
          <td className={cx(CELL, 'font-bold')}>{regionName(r.key)}</td>
          <td className={CELL}>{CLIMATE_WORDS[r.climate_group]}</td>
          <td className={CELL}>{r.states}</td>
          <td className={CELL}>{r.districts}</td>
          <td className={CELL}>{r.gardeners}</td>
          <td className={cx(CELL, 'text-right')}>
            <ViewLink to={`/plants/reference/regions/${r.key}`} name={regionName(r.key)} />
          </td>
        </tr>
      ))}
    </Table>
  );
}

function Methods() {
  const methods = useList(queryKeys.referenceMethods, '/admin/reference/methods', methodRowSchema);
  if (!methods.data) return <States query={methods} />;
  return (
    <Table label="Growing methods" columns={['Method', 'Key', 'Journey', 'Short name', 'Starts from', 'Used by', 'Status']}>
      {methods.data.map((m) => (
        <tr key={m.key} className="border-t border-outline-variant/40">
          <td className={cx(CELL, 'font-bold')}>{m.readable ? m.label : UNREADABLE}</td>
          <td className={cx(CELL, 'font-label text-xs text-on-surface-variant')}>{m.key}</td>
          <td className={CELL}>{m.journey ? JOURNEY_WORDS[m.journey] : '—'}</td>
          <td className={CELL}>{m.short ?? '—'}</td>
          <td className={CELL}>{m.material ?? 'Seed'}</td>
          <td className={CELL}>
            <UsedByLinks crops={m.used_by} />
          </td>
          <td className={CELL}>
            <StatusBadge status={m.status} />
          </td>
          <td className={CELL} />
        </tr>
      ))}
    </Table>
  );
}

function CareSteps() {
  const steps = useList(queryKeys.referenceCareSteps, '/admin/reference/care-steps', careStepRowSchema);
  if (!steps.data) return <States query={steps} />;
  return (
    <Table label="Care steps" columns={['Reminder title', 'Crop-page title', 'Key', 'Used by', 'Status']}>
      {steps.data.map((s) => (
        <tr key={s.key} className="border-t border-outline-variant/40">
          <td className={cx(CELL, 'font-bold')}>{s.readable ? s.title : UNREADABLE}</td>
          <td className={CELL}>{s.label_title ?? '—'}</td>
          <td className={cx(CELL, 'font-label text-xs text-on-surface-variant')}>{s.key}</td>
          <td className={CELL}>
            <UsedByLinks crops={s.used_by} />
          </td>
          <td className={CELL}>
            <StatusBadge status={s.status} />
          </td>
          <td className={CELL} />
        </tr>
      ))}
    </Table>
  );
}

const VIEWS: Record<ListName, () => React.JSX.Element> = { regions: Regions, methods: Methods, 'care-steps': CareSteps };

/** The shared items plants hang off: regions, growing methods, care steps. Read-only. */
export function ReferenceScreen() {
  const [params] = useSearchParams();
  const list = listFrom(params.get('list'));
  const View = VIEWS[list];
  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-headline text-2xl font-bold text-primary">Plants</h1>
      <PlantsTabs />
      <nav aria-label="Reference lists" className="flex flex-wrap gap-1 border-b border-outline-variant/40">
        {LISTS.map((l) => (
          <Link
            key={l.list}
            to={`/plants/reference?list=${l.list}`}
            aria-current={l.list === list ? 'page' : undefined}
            className={cx('px-3 py-2 font-label text-sm', l.list === list ? 'border-b-2 border-primary font-bold text-primary' : 'text-on-surface-variant')}
          >
            {l.label}
          </Link>
        ))}
      </nav>
      <View />
    </section>
  );
}
