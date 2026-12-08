import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { useApi } from '../../lib/api-client';
import { ApiError } from '../../lib/errors';
import { messageFor } from '../../lib/messages';
import { queryKeys } from '../../lib/queries';
import { regionSchema, type Region } from '../../lib/reference-schemas';
import { ErrorState, Icon, Loading, StatusBadge, ViewLink, cx } from '../../ui';
import { Block, Stat, Stats } from './entries/parts';
import { CELL, CLIMATE_WORDS, Table, regionName } from './reference-parts';

function FruitTrees({ region }: { region: Region }) {
  if (region.fruit_types.length === 0) return <p className="font-body text-sm text-on-surface-variant">No tree care for this region yet</p>;
  return (
    <Table label="Fruit trees" viewable columns={['Fruit tree', 'Calendar', 'Status']}>
      {region.fruit_types.map((f) => (
        <tr key={f.key} className="border-t border-outline-variant/40">
          <td className={cx(CELL, 'font-bold')}>{f.name}</td>
          <td className={CELL}>{f.same_as ? `Same as ${regionName(f.same_as)}` : 'Its own'}</td>
          <td className={CELL}>
            <StatusBadge status={f.status} />
          </td>
          <td className={cx(CELL, 'text-right')}>
            <ViewLink to={`/plants/fruit-types/${encodeURIComponent(f.key)}`} name={f.name} />
          </td>
        </tr>
      ))}
    </Table>
  );
}

function RegionView({ region }: { region: Region }) {
  return (
    <>
      <header className="flex flex-col gap-2 rounded-3xl bg-primary-fixed/50 p-6">
        <span className="font-label text-xs font-bold uppercase tracking-wider text-on-surface-variant">Region</span>
        <h1 className="font-headline text-3xl font-bold text-primary">{regionName(region.key)}</h1>
      </header>
      <Stats>
        <Stat label="Climate group" value={CLIMATE_WORDS[region.climate_group]} />
        <Stat label="States" value={String(region.states)} />
        <Stat label="Districts" value={String(region.districts)} />
        <Stat label="Gardeners" value={String(region.gardeners)} />
      </Stats>
      <Block title="Season tips">
        {region.season_guide ? (
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={region.season_guide.status} />
            <ViewLink to={`/plants/season-guide/${encodeURIComponent(region.season_guide.key)}`} name="season tips" />
          </div>
        ) : (
          <p className="font-body text-sm text-on-surface-variant">No season tips for this region yet</p>
        )}
      </Block>
      <Block title="Fruit trees">
        <FruitTrees region={region} />
      </Block>
      <Block title="States and districts">
        <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
          {region.state_list.map((s) => (
            <section key={s.name} aria-label={s.name} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-surface-container-low p-4">
              <h3 className="flex items-baseline justify-between gap-2 font-label text-sm font-bold text-primary">
                {s.name}
                <span className="font-normal text-on-surface-variant">{s.districts.length}</span>
              </h3>
              <p className="font-body text-sm leading-relaxed text-on-surface">
                {s.districts.map((d, i) => (
                  <span key={d}>
                    {d}
                    {i < s.districts.length - 1 && <span className="text-on-surface-variant"> · </span>}
                  </span>
                ))}
              </p>
            </section>
          ))}
        </div>
      </Block>
    </>
  );
}

/** One region: its climate group, gardeners, season tips, fruit trees, states and districts. */
export function RegionScreen() {
  const key = useParams().region ?? '';
  const api = useApi();
  const region = useQuery({
    queryKey: queryKeys.referenceRegion(key),
    queryFn: () => api.get(`/admin/reference/regions/${encodeURIComponent(key)}`, regionSchema),
  });
  const notFound = region.error instanceof ApiError && region.error.status === 404;
  return (
    <section className="flex flex-col gap-6">
      <Link to="/plants/reference?list=regions" className="flex items-center gap-1 font-label text-sm text-on-surface-variant">
        <Icon name="arrow_back" className="text-[18px]" />
        Regions
      </Link>
      {region.isPending && <Loading />}
      {notFound && <ErrorState message="No such region" />}
      {region.isError && !notFound && <ErrorState message={messageFor(region.error)} onRetry={() => void region.refetch()} />}
      {region.data && <RegionView region={region.data} />}
    </section>
  );
}
