import type { AdviceEntry as Advice, PerennialFlowerEntry as Flower, SeasonGuideEntry as Guide } from '../../../lib/catalogue-schemas';
import { MONTHS, span } from '../../../lib/words';
import { MonthStrip } from '../../../ui';
import { Block, GROUPS, Line, Notes } from './parts';

export function PerennialFlowerEntry({ flower }: { flower: Flower }) {
  return (
    <>
      <Block title="About">
        {flower.hi?.name && <Line>{flower.hi.name}</Line>}
        <Line>Also called: {flower.aliases.join(', ') || '—'}</Line>
        <Line>First flowers in {span(flower.first_bloom_months)} months</Line>
        <Line>Lives {span(flower.lifespan_months)} months</Line>
      </Block>
      <Block title="When it blooms">
        {GROUPS.map((g) => (
          <MonthStrip key={g.key} label={g.label} windows={flower.bloom[g.key]} word="bloom" />
        ))}
      </Block>
      <Block title="Care">
        {GROUPS.map((g) => (
          <div key={g.key} className="flex flex-col gap-1">
            <h3 className="font-label text-sm font-bold text-on-surface">{g.label}</h3>
            {flower.care[g.key].length === 0 && <Line>None</Line>}
            {[...flower.care[g.key]]
              .sort((a, b) => a.month - b.month)
              .map((item) => (
                <Line key={item.key}>
                  {MONTHS[item.month - 1]}: {item.title}
                </Line>
              ))}
          </div>
        ))}
      </Block>
      <Notes notes={flower.notes} />
    </>
  );
}

export function SeasonGuideEntry({ guide }: { guide: Guide }) {
  return (
    <>
      {guide.months.map((month, i) => (
        <Block key={MONTHS[i]} title={`${MONTHS[i]} · ${month.season}`}>
          <Line>{month.headline}</Line>
          <ul className="list-disc pl-5">
            {month.points.map((p) => (
              <li key={p} className="font-body text-sm text-on-surface">
                {p}
              </li>
            ))}
          </ul>
          {month.hi?.headline && <Line>{month.hi.headline}</Line>}
          {month.hi?.points && (
            <ul className="list-disc pl-5">
              {month.hi.points.map((p) => (
                <li key={p} className="font-body text-sm text-on-surface">
                  {p}
                </li>
              ))}
            </ul>
          )}
        </Block>
      ))}
      <Notes notes={guide.notes} />
    </>
  );
}

export function AdviceEntry({ advice }: { advice: Advice }) {
  return (
    <>
      <Block title="English">
        <Line>{advice.en}</Line>
      </Block>
      <Block title="Hindi">
        <Line>{advice.hi ?? 'Not written yet'}</Line>
      </Block>
      <Notes notes={advice.notes} />
    </>
  );
}
