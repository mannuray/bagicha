import type { CropEntry as Crop } from '../../../lib/catalogue-schemas';
import { span } from '../../../lib/words';
import { MonthStrip } from '../../../ui';
import { Block, Chips, Columns, Fact, Facts, GROUPS, Hi, Notes, Stat, Stats } from './parts';

function KeyNumbers({ crop }: { crop: Crop }) {
  const first = crop.kind === 'FLOWER' ? 'First flowers' : 'First harvest';
  return (
    <Stats>
      <Stat label="To sprout" value={`${span(crop.germination_days)} days`} />
      {crop.transplant_after_days && <Stat label="Transplant" value={`${span(crop.transplant_after_days)} days`} />}
      <Stat label={first} value={`${span(crop.days_to_first_harvest)} days`} />
      {GROUPS.flatMap((g) => {
        const days = crop.harvest_by_group?.[g.key];
        return days ? [<Stat key={g.key} label={`${first}, ${g.label}`} value={`${span(days)} days`} />] : [];
      })}
      <Stat label={crop.kind === 'FLOWER' ? 'Flowers for' : 'Harvest for'} value={`${crop.harvest_span_days} days`} />
      {crop.thin_after_days !== null && <Stat label="Thin at" value={`${crop.thin_after_days} days`} />}
      {crop.succession_every_days !== null && <Stat label="Sow again every" value={`${crop.succession_every_days} days`} />}
    </Stats>
  );
}

/** Care steps in order, as a timeline of day badges. */
function CareSteps({ crop }: { crop: Crop }) {
  const named = (title: string) => title.replaceAll('{name}', crop.name.toLowerCase());
  if (crop.care.length === 0) return <p className="font-body text-sm text-on-surface-variant">None</p>;
  return (
    <ol aria-label="Care steps" className="flex flex-col border-l-2 border-primary-fixed pl-5">
      {crop.care.map((step) => (
        <li key={step.key} className="relative flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-2">
          <span aria-hidden className="absolute -left-[27px] top-3.5 size-3 rounded-full bg-primary" />
          <span className="rounded-full bg-primary px-2.5 py-0.5 font-label text-xs font-bold text-on-primary">Day {step.days}</span>
          <span className="font-label text-xs text-on-surface-variant">{step.after === 'SOWING' ? 'after sowing' : 'after transplanting'}</span>
          <span className="w-full font-body text-sm text-on-surface">{named(step.title)}</span>
        </li>
      ))}
    </ol>
  );
}

export function CropEntry({ crop }: { crop: Crop }) {
  return (
    <Columns
      main={
        <>
          <Block title="Key numbers">
            <KeyNumbers crop={crop} />
          </Block>
          <Block title="When to sow">
            {GROUPS.map((g) => (
              <MonthStrip key={g.key} label={g.label} windows={crop.windows[g.key]} word="sow" />
            ))}
          </Block>
          <Block title="Care steps">
            <CareSteps crop={crop} />
          </Block>
        </>
      }
      side={
        <>
          <Block title="About">
            <div className="flex flex-col gap-1">
              <p className="font-body text-sm text-on-surface">{crop.description}</p>
              {crop.hi?.description && <Hi className="text-sm">{crop.hi.description}</Hi>}
            </div>
            <Facts>
              <Fact label="Family">{crop.family}</Fact>
              <Fact label="Sun">{crop.sun === 'FULL' ? 'Full sun, 6+ hours' : 'Part sun, 3–5 hours'}</Fact>
              <Fact label="Also called">
                <Chips words={crop.aliases} />
              </Fact>
              {crop.tags.length > 0 && (
                <Fact label="Tags">
                  <Chips words={crop.tags} />
                </Fact>
              )}
            </Facts>
          </Block>
          <Block title="How it is grown">
            <Facts>
              <Fact label="Method">{crop.method ? crop.method.label : 'Missing from the catalogue'}</Fact>
              {crop.method && <Fact label="Short name">{crop.method.short}</Fact>}
              {crop.method?.material && <Fact label="Starts from">{crop.method.material}</Fact>}
              <Fact label="Family of 4">
                <span>{crop.guide.plants_for_family_of_4}</span>
                {crop.hi?.plants_for_family_of_4 && <Hi>{crop.hi.plants_for_family_of_4}</Hi>}
              </Fact>
              <Fact label="Container">
                <span>{crop.guide.container}</span>
                {crop.hi?.container && <Hi>{crop.hi.container}</Hi>}
              </Fact>
              <Fact label="Spacing">{`${span(crop.guide.spacing_cm)} cm`}</Fact>
            </Facts>
          </Block>
          <Notes notes={crop.notes} />
        </>
      }
    />
  );
}
