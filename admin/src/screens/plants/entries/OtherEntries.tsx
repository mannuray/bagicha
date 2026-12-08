import type { AdviceEntry as Advice, PerennialFlowerEntry as Flower, SeasonGuideEntry as Guide } from '../../../lib/catalogue-schemas';
import { MONTHS, span } from '../../../lib/words';
import { MonthStrip } from '../../../ui';
import { Block, Chips, Columns, Fact, Facts, GROUPS, Hi, Notes, Stat, Stats } from './parts';

const CARD = 'flex min-w-0 flex-col gap-2 rounded-2xl bg-surface-container-low p-4';

export function PerennialFlowerEntry({ flower }: { flower: Flower }) {
  return (
    <Columns
      main={
        <>
          <Block title="Key numbers">
            <Stats>
              <Stat label="First flowers" value={`${span(flower.first_bloom_months)} months`} />
              <Stat label="Lifespan" value={`${span(flower.lifespan_months)} months`} />
            </Stats>
          </Block>
          <Block title="When it blooms">
            {GROUPS.map((g) => (
              <MonthStrip key={g.key} label={g.label} windows={flower.bloom[g.key]} word="bloom" />
            ))}
          </Block>
          <Block title="Care">
            <div className="grid gap-3 md:grid-cols-3">
              {GROUPS.map((g) => (
                <section key={g.key} aria-label={`${g.label} care`} className={CARD}>
                  <h3 className="font-label text-sm font-bold text-primary">{g.label}</h3>
                  {flower.care[g.key].length === 0 && <p className="font-body text-sm text-on-surface-variant">None</p>}
                  <ul className="flex flex-col gap-2">
                    {[...flower.care[g.key]]
                      .sort((a, b) => a.month - b.month)
                      .map((item) => (
                        <li key={item.key} className="flex items-baseline gap-2 font-body text-sm text-on-surface">
                          <span className="w-9 shrink-0 font-label text-xs font-bold text-on-surface-variant">{MONTHS[item.month - 1]}</span>
                          <span>{item.title}</span>
                        </li>
                      ))}
                  </ul>
                </section>
              ))}
            </div>
          </Block>
        </>
      }
      side={
        <>
          <Block title="About">
            <Facts>
              <Fact label="Also called">
                <Chips words={flower.aliases} />
              </Fact>
            </Facts>
          </Block>
          <Notes notes={flower.notes} />
        </>
      }
    />
  );
}

export function SeasonGuideEntry({ guide }: { guide: Guide }) {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {guide.months.map((month, i) => (
          <section key={MONTHS[i]} aria-label={MONTHS[i]} className="flex min-w-0 flex-col gap-3 rounded-3xl bg-surface-container-lowest p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-lg font-bold text-on-surface">{MONTHS[i]}</h2>
              <span className="rounded-full bg-primary-fixed px-2.5 py-0.5 font-label text-xs text-on-primary-fixed">{month.season}</span>
            </div>
            <p className="font-body text-sm font-bold text-on-surface">{month.headline}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 font-body text-sm text-on-surface">
              {month.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            {month.hi && (month.hi.headline || month.hi.points) && (
              <div className="flex flex-col gap-1 border-t border-outline-variant/40 pt-3 text-sm">
                {month.hi.headline && <Hi className="font-bold">{month.hi.headline}</Hi>}
                {month.hi.points && (
                  <ul className="flex list-disc flex-col gap-1 pl-5">
                    {month.hi.points.map((p) => (
                      <li key={p}>
                        <Hi>{p}</Hi>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        ))}
      </div>
      <Notes notes={guide.notes} />
    </>
  );
}

export function AdviceEntry({ advice }: { advice: Advice }) {
  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        <Block title="English">
          <p className="font-body text-base text-on-surface">{advice.en}</p>
        </Block>
        <Block title="Hindi">
          {advice.hi ? <Hi className="text-base">{advice.hi}</Hi> : <p className="font-body text-sm text-on-surface-variant">Not written yet</p>}
        </Block>
      </div>
      <Notes notes={advice.notes} />
    </>
  );
}
