import type { Anchor, FruitTypeEntry as FruitType, RegionCare, TreeCareItem } from '../../../lib/catalogue-schemas';
import { MONTHS, MONTH_NAMES, humanize, span } from '../../../lib/words';
import { StatusBadge } from '../../../ui';
import { Block, Chips, Fact, Facts, Hi, Line, Notes, Stat, Stats } from './parts';

/** "1 Jul – 31 Jul". */
function dates(when: Extract<Anchor, { kind: 'CALENDAR' }>): string {
  const day = ([month, d]: readonly [number, number]) => `${d} ${MONTHS[month - 1]}`;
  return `${day(when.from)} – ${day(when.to)}`;
}

function offset(when: Exclude<Anchor, { kind: 'CALENDAR' }>): string {
  const after = when.kind === 'FROM_PLANTING' ? 'planting' : humanize(when.choice).toLowerCase();
  return `Days ${span([when.fromDays, when.toDays])} after ${after}`;
}

const CARD = 'flex min-w-0 flex-col gap-2 rounded-2xl bg-surface-container-low p-4';

/** One region's care: calendar items by month, then those timed from planting. */
function RegionCalendar({ name, items }: { name: string; items: TreeCareItem[] }) {
  const calendar = items.flatMap((it) => (it.when.kind === 'CALENDAR' ? [{ item: it, when: it.when }] : []));
  const byMonth = MONTHS.map((_, i) =>
    calendar.filter((c) => c.when.from[0] === i + 1).sort((a, b) => a.when.from[1] - b.when.from[1]),
  );
  const timed = items.filter((it) => it.when.kind !== 'CALENDAR');
  return (
    <section aria-label={name} className={CARD}>
      <h3 className="font-label text-sm font-bold text-primary">{name}</h3>
      <dl className="grid grid-cols-[3rem_1fr] gap-x-3 gap-y-1">
        {byMonth.map((list, i) =>
          list.length === 0 ? null : (
            <div key={MONTHS[i]} className="contents">
              <dt className="font-label text-xs font-bold text-on-surface-variant">{MONTHS[i]}</dt>
              <dd className="flex flex-col font-body text-sm text-on-surface">
                {list.map(({ item, when }) => (
                  <span key={item.key} className="flex flex-wrap gap-x-2">
                    <span>{item.title}</span>
                    <span className="text-on-surface-variant">{dates(when)}</span>
                  </span>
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
    <div className="grid items-start gap-3 md:grid-cols-2">
      {Object.entries(regions).map(([region, care]) => {
        const other = sameAs(care);
        return other ? (
          <section key={region} aria-label={humanize(region)} className={CARD}>
            <h3 className="font-label text-sm font-bold text-primary">{humanize(region)}</h3>
            <p className="font-body text-sm text-on-surface-variant">Same as {humanize(other)}</p>
          </section>
        ) : (
          <RegionCalendar key={region} name={humanize(region)} items={'items' in care ? (care.items as TreeCareItem[]) : []} />
        );
      })}
    </div>
  );
}

export function FruitTypeEntry({ fruit }: { fruit: FruitType }) {
  const { type, varieties, care } = fruit;
  return (
    <>
      <Block title="Life">
        <Stats>
          <Stat label="First fruit" value={`${span(type.life.first_fruit_months)} months`} />
          <Stat label="Productive until" value={`${span(type.life.productive_until_months)} months`} />
          <Stat label="Lifespan" value={`${span(type.life.lifespan_months)} months`} />
          <Stat label="Fruiting year starts" value={MONTH_NAMES[(type.cycle_start_month ?? 1) - 1]!} />
        </Stats>
        <Facts>
          <Fact label="Matched by">
            <Chips words={type.match_aliases} />
          </Fact>
        </Facts>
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
                  <td className="py-2 pr-3">{v.hindi_name ? <Hi>{v.hindi_name}</Hi> : '—'}</td>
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
        {!fruit.care_reviewed && (
          <p className="rounded-2xl bg-tertiary-fixed px-4 py-3 font-body text-sm text-on-tertiary-fixed">Care not reviewed yet</p>
        )}
        {care && (
          <>
            {care.status !== 'APPROVED' && <StatusBadge status={care.status} />}
            <Regions regions={care.regions} />
            {care.kinds?.map((kind) => (
              <section key={kind.key} aria-label={humanize(kind.key)} className="flex flex-col gap-3 border-t border-outline-variant/40 pt-4">
                <h3 className="font-headline text-base font-bold text-primary">{humanize(kind.key)}</h3>
                <Line>Grown in: {kind.grownIn.map(humanize).join(', ') || '—'}</Line>
                <Regions regions={kind.regions} />
                {kind.pendingRegions && kind.pendingRegions.length > 0 && (
                  <Line>Waiting for reviewed care: {kind.pendingRegions.map(humanize).join(', ')}</Line>
                )}
              </section>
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
