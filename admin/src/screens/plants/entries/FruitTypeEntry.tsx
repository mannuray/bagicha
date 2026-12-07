import type { Anchor, FruitTypeEntry as FruitType, RegionCare, TreeCareItem } from '../../../lib/catalogue-schemas';
import { MONTHS, MONTH_NAMES, humanize, span } from '../../../lib/words';
import { StatusBadge } from '../../../ui';
import { Block, Line, Notes } from './parts';

function offset(when: Exclude<Anchor, { kind: 'CALENDAR' }>): string {
  const after = when.kind === 'FROM_PLANTING' ? 'planting' : humanize(when.choice).toLowerCase();
  return `Days ${span([when.fromDays, when.toDays])} after ${after}`;
}

/** One region's care: calendar items by month, then those timed from planting. */
function RegionCalendar({ name, items }: { name: string; items: TreeCareItem[] }) {
  const byMonth = MONTHS.map((_, i) => items.filter((it) => it.when.kind === 'CALENDAR' && it.when.from[0] === i + 1));
  const timed = items.filter((it) => it.when.kind !== 'CALENDAR');
  return (
    <section aria-label={name} className="flex flex-col gap-2">
      <h3 className="font-label text-sm font-bold text-on-surface">{name}</h3>
      <dl className="grid grid-cols-[3rem_1fr] gap-x-3 gap-y-1">
        {byMonth.map((list, i) =>
          list.length === 0 ? null : (
            <div key={MONTHS[i]} className="contents">
              <dt className="font-label text-xs font-bold text-on-surface-variant">{MONTHS[i]}</dt>
              <dd className="flex flex-col font-body text-sm text-on-surface">
                {list.map((it) => (
                  <span key={it.key}>{it.title}</span>
                ))}
              </dd>
            </div>
          ),
        )}
      </dl>
      {timed.length > 0 && (
        <>
          <h4 className="font-label text-xs font-bold text-on-surface-variant">Timed from planting</h4>
          <ul className="flex flex-col gap-1">
            {timed.map((it) => (
              <li key={it.key} className="font-body text-sm text-on-surface">
                {offset(it.when as Exclude<Anchor, { kind: 'CALENDAR' }>)}: {it.title}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** A region that borrows another region's calendar. */
function sameAs(care: RegionCare): string | null {
  return 'sameAs' in care && typeof care.sameAs === 'string' ? care.sameAs : null;
}

function Regions({ regions }: { regions: Record<string, RegionCare> }) {
  return (
    <>
      {Object.entries(regions).map(([region, care]) => {
        const other = sameAs(care);
        return other ? (
          <Line key={region}>
            {humanize(region)}: same as {humanize(other)}
          </Line>
        ) : (
          <RegionCalendar key={region} name={humanize(region)} items={'items' in care ? (care.items as TreeCareItem[]) : []} />
        );
      })}
    </>
  );
}

export function FruitTypeEntry({ fruit }: { fruit: FruitType }) {
  const { type, varieties, care } = fruit;
  return (
    <>
      <Block title="Life">
        <Line>First fruit in {span(type.life.first_fruit_months)} months</Line>
        <Line>Productive until {span(type.life.productive_until_months)} months</Line>
        <Line>Lives {span(type.life.lifespan_months)} months</Line>
        <Line>Fruiting year starts in {MONTH_NAMES[(type.cycle_start_month ?? 1) - 1]}</Line>
        <Line>Matched by: {type.match_aliases.join(', ')}</Line>
      </Block>
      <Block title="Varieties">
        <div className="overflow-x-auto">
          <table aria-label="Varieties" className="w-full text-left font-body text-sm text-on-surface">
            <thead>
              <tr>
                {['Name', 'Hindi', 'Regions', 'Status'].map((c) => (
                  <th key={c} scope="col" className="py-2 pr-3 font-label text-xs uppercase tracking-wider text-on-surface-variant">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {varieties.map((v) => (
                <tr key={v.key} className="border-t border-outline-variant/40">
                  <td className="py-2 pr-3">{v.display_name}</td>
                  <td className="py-2 pr-3">{v.hindi_name ?? '—'}</td>
                  <td className="py-2 pr-3">{v.regions.map(humanize).join(', ')}</td>
                  <td className="py-2 pr-3">
                    <StatusBadge status={v.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>
      <Block title="Tree care">
        {!fruit.care_reviewed && <Line>Care not reviewed yet</Line>}
        {care && (
          <>
            {care.status !== 'APPROVED' && <StatusBadge status={care.status} />}
            <Regions regions={care.regions} />
            {care.kinds?.map((kind) => (
              <div key={kind.key} className="flex flex-col gap-2">
                <h3 className="font-label text-sm font-bold text-primary">{humanize(kind.key)}</h3>
                <Regions regions={kind.regions} />
              </div>
            ))}
            {care.pendingRegions && care.pendingRegions.length > 0 && (
              <Line>Waiting for reviewed care: {care.pendingRegions.map(humanize).join(', ')}</Line>
            )}
            <ul className="flex flex-col gap-1">
              {care.sources.map((s) => (
                <li key={s} className="break-all font-body text-xs text-on-surface-variant">
                  {s}
                </li>
              ))}
            </ul>
          </>
        )}
      </Block>
      <Notes notes={type.notes} />
    </>
  );
}
