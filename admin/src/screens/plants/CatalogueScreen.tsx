import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useApi } from '../../lib/api-client';
import { catalogueRowSchema, catalogueSummarySchema, type CatalogueRow } from '../../lib/catalogue-schemas';
import { messageFor } from '../../lib/messages';
import { queryKeys } from '../../lib/queries';
import { useDebounced } from '../../lib/use-debounced';
import { ErrorState, Loading, Pager, SelectField, StatusBadge, TextField, ViewLink, cx } from '../../ui';
import { JOURNEY_WORDS, KINDS, kindFrom, type CatalogueKind } from './kinds';
import { PlantsTabs } from './PlantsTabs';

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'RETIRED', label: 'Retired' },
];
const COLUMNS = ['Name', 'Hindi', 'Family', 'Journey', 'Status'];

function Summary() {
  const api = useApi();
  const summary = useQuery({ queryKey: queryKeys.catalogue, queryFn: () => api.get('/admin/catalogue', catalogueSummarySchema) });
  if (!summary.data) return null;
  const { version, counts } = summary.data;
  const parts = (['APPROVED', 'DRAFT', 'RETIRED'] as const)
    .filter((s) => (counts[s] ?? 0) > 0)
    .map((s) => `${counts[s]} ${s.toLowerCase()}`);
  return (
    <div className="flex flex-col gap-1">
      <span className="font-label text-sm font-bold text-on-surface">Catalogue version {version}</span>
      <span className="font-body text-sm text-on-surface-variant">{parts.join(' · ')}</span>
    </div>
  );
}

function Row({ kind, row }: { kind: CatalogueKind; row: CatalogueRow }) {
  const to = `/plants/${kind}/${encodeURIComponent(row.key)}`;
  return (
    <tr className="border-t border-outline-variant/40">
      <td className="px-3 py-3">
        <Link to={to} className="font-bold text-primary underline-offset-2 hover:underline">
          {row.name}
        </Link>
      </td>
      <td className="px-3 py-3">{row.readable ? (row.hindi_name ?? '—') : <span className="text-error">Can't be read</span>}</td>
      <td className="px-3 py-3">{row.family ?? '—'}</td>
      <td className="px-3 py-3">{row.journey ? JOURNEY_WORDS[row.journey] : '—'}</td>
      <td className="px-3 py-3">
        <StatusBadge status={row.status} />
      </td>
      <td className="px-3 py-3 text-right">
        <ViewLink to={to} name={row.name} />
      </td>
    </tr>
  );
}

/** One kind's entries; remounted per kind so search and paging start fresh. */
function CatalogueList({ kind }: { kind: CatalogueKind }) {
  const api = useApi();
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const q = useDebounced(text.trim(), 300);
  // A page belongs to the search and filter it was chosen for.
  const [paging, setPaging] = useState({ q: '', status: '', page: 1 });
  const page = paging.q === q && paging.status === status ? paging.page : 1;
  const list = useQuery({
    queryKey: queryKeys.catalogueList(kind, q, status, page),
    queryFn: () => api.getPage(`/admin/catalogue/${kind}`, catalogueRowSchema, { q, status, page }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <div className="flex flex-wrap gap-4">
        <div className="w-full max-w-sm">
          <TextField label="Search" type="search" maxLength={100} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="w-40">
          <SelectField label="Status" options={STATUS_FILTERS} value={status} onChange={(e) => setStatus(e.target.value)} />
        </div>
      </div>
      {list.isPending && <Loading />}
      {list.isError && <ErrorState message={messageFor(list.error)} onRetry={() => void list.refetch()} />}
      {list.data && list.data.items.length === 0 && (
        <p className="py-10 text-center font-body text-sm text-on-surface-variant">Nothing here</p>
      )}
      {list.data && list.data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-3xl bg-surface-container-lowest shadow-sm">
            <table className="w-full text-left font-body text-sm text-on-surface">
              <thead>
                <tr>
                  {COLUMNS.map((c) => (
                    <th key={c} scope="col" className="px-3 py-3 font-label text-xs uppercase tracking-wider text-on-surface-variant">
                      {c}
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-3">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((row) => (
                  <Row key={row.key} kind={kind} row={row} />
                ))}
              </tbody>
            </table>
          </div>
          <Pager meta={list.data.pagination} onPage={(p) => setPaging({ q, status, page: p })} />
        </>
      )}
    </>
  );
}

/** The plant catalogue as stored, drafts included. Read-only. */
export function CatalogueScreen() {
  const [params] = useSearchParams();
  const kind = kindFrom(params.get('kind'));
  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-headline text-2xl font-bold text-primary">Plants</h1>
      <PlantsTabs />
      <Summary />
      <nav aria-label="Catalogue lists" className="flex flex-wrap gap-1 border-b border-outline-variant/40">
        {KINDS.map((k) => (
          <Link
            key={k.kind}
            to={`/plants?kind=${k.kind}`}
            aria-current={k.kind === kind ? 'page' : undefined}
            className={cx('px-3 py-2 font-label text-sm', k.kind === kind ? 'border-b-2 border-primary font-bold text-primary' : 'text-on-surface-variant')}
          >
            {k.label}
          </Link>
        ))}
      </nav>
      <CatalogueList key={kind} kind={kind} />
    </section>
  );
}
