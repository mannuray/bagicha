import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useApi } from '../../lib/api-client';
import { plantsOverviewSchema, type PlantCount } from '../../lib/catalogue-schemas';
import { messageFor } from '../../lib/messages';
import { queryKeys } from '../../lib/queries';
import { ErrorState, Loading, SelectField } from '../../ui';
import { PlantsTabs } from './PlantsTabs';

function CountTable({ title, rows, note }: { title: string; rows: Array<PlantCount & { draft_exists?: boolean }>; note?: string }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-3xl bg-surface-container-lowest p-6 shadow-sm">
      <h2 className="font-headline text-lg font-bold text-on-surface">{title}</h2>
      {note && <p className="font-body text-xs text-on-surface-variant">{note}</p>}
      {rows.length === 0 ? (
        <p className="font-body text-sm text-on-surface-variant">None</p>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label={title} className="w-full text-left font-body text-sm text-on-surface">
            <thead>
              <tr>
                {['Name', 'Plants', 'Gardeners'].map((c) => (
                  <th key={c} scope="col" className="py-2 pr-3 font-label text-xs uppercase tracking-wider text-on-surface-variant">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-outline-variant/40">
                  <td className="py-2 pr-3">
                    {r.name}
                    {r.draft_exists && (
                      <span className="ml-2 rounded-full bg-tertiary-container px-2 py-0.5 font-label text-xs text-on-tertiary-container">Draft exists</span>
                    )}
                  </td>
                  <td className="py-2 pr-3">{r.plants}</td>
                  <td className="py-2 pr-3">{r.gardeners}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** What gardeners grow now, as counts. Never who. */
export function GrowingScreen() {
  const api = useApi();
  const [district, setDistrict] = useState('');
  const overview = useQuery({
    queryKey: queryKeys.plantsOverview(district),
    queryFn: () => api.get('/admin/plants/overview', plantsOverviewSchema, { district }),
    placeholderData: keepPreviousData,
  });
  const districts = overview.data?.districts ?? [];
  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-headline text-2xl font-bold text-primary">Plants</h1>
      <PlantsTabs />
      <div className="w-56">
        <SelectField
          label="District"
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          options={[{ value: '', label: 'All districts' }, ...districts.map((d) => ({ value: d, label: d }))]}
        />
      </div>
      {overview.isPending && <Loading />}
      {overview.isError && <ErrorState message={messageFor(overview.error)} onRetry={() => void overview.refetch()} />}
      {overview.data && (
        <div className="grid gap-6 lg:grid-cols-2">
          <CountTable title="Most grown" rows={overview.data.most_grown} />
          <div className="flex flex-col gap-6">
            <CountTable
              title="Not in the catalogue"
              rows={overview.data.not_in_catalogue}
              note="Plants whose name matched no catalogue entry, by the name gardeners typed."
            />
            <CountTable title="Care not reviewed yet" rows={overview.data.care_not_reviewed} note="Fruit trees gardeners grow that have no reviewed care." />
          </div>
        </div>
      )}
    </section>
  );
}
