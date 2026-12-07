import type { CropEntry as Crop } from '../../../lib/catalogue-schemas';
import { span } from '../../../lib/words';
import { MonthStrip } from '../../../ui';
import { Block, GROUPS, Line, Notes } from './parts';

export function CropEntry({ crop }: { crop: Crop }) {
  const flower = crop.kind === 'FLOWER';
  const named = (title: string) => title.replaceAll('{name}', crop.name.toLowerCase());
  return (
    <>
      <Block title="About">
        {crop.hi?.name && <Line>{crop.hi.name}</Line>}
        <Line>
          <i>{crop.scientific_name}</i>
        </Line>
        <Line>Family: {crop.family}</Line>
        <Line>{crop.description}</Line>
        {crop.hi?.description && <Line>{crop.hi.description}</Line>}
        <Line>Sun: {crop.sun === 'FULL' ? 'Full sun, 6+ hours' : 'Part sun, 3–5 hours'}</Line>
        <Line>Also called: {crop.aliases.join(', ') || '—'}</Line>
        {crop.tags.length > 0 && <Line>Tags: {crop.tags.join(', ')}</Line>}
      </Block>
      <Block title="When to sow">
        {GROUPS.map((g) => (
          <MonthStrip key={g.key} label={g.label} windows={crop.windows[g.key]} word="sow" />
        ))}
      </Block>
      <Block title="Timings">
        <Line>Sprouts in {span(crop.germination_days)} days</Line>
        {crop.transplant_after_days && <Line>Transplant {span(crop.transplant_after_days)} days after sowing</Line>}
        <Line>
          {flower ? 'First flowers' : 'First harvest'} {span(crop.days_to_first_harvest)} days after sowing
        </Line>
        {GROUPS.flatMap((g) => {
          const days = crop.harvest_by_group?.[g.key];
          return days
            ? [
                <Line key={g.key}>
                  {g.label}: {flower ? 'first flowers' : 'first harvest'} {span(days)} days after sowing
                </Line>,
              ]
            : [];
        })}
        <Line>{flower ? 'Flowers' : 'Harvest'} for about {crop.harvest_span_days} days</Line>
        {crop.thin_after_days !== null && <Line>Thin {crop.thin_after_days} days after sowing</Line>}
        {crop.succession_every_days !== null && <Line>Sow again every {crop.succession_every_days} days</Line>}
      </Block>
      <Block title="How it is grown">
        <Line>{crop.method ? crop.method.label : 'Method missing from the catalogue'}</Line>
        {crop.method && <Line>Short name: {crop.method.short}</Line>}
        {crop.method?.material && <Line>Starts from: {crop.method.material}</Line>}
        <Line>For a family of 4: {crop.guide.plants_for_family_of_4}</Line>
        {crop.hi?.plants_for_family_of_4 && <Line>{crop.hi.plants_for_family_of_4}</Line>}
        <Line>Container: {crop.guide.container}</Line>
        {crop.hi?.container && <Line>{crop.hi.container}</Line>}
        <Line>Spacing: {span(crop.guide.spacing_cm)} cm</Line>
      </Block>
      <Block title="Care steps">
        {crop.care.length === 0 && <Line>None</Line>}
        <ol className="flex flex-col gap-1">
          {crop.care.map((step) => (
            <li key={step.key} className="font-body text-sm text-on-surface">
              Day {step.days} after {step.after === 'SOWING' ? 'sowing' : 'transplanting'}: {named(step.title)}
            </li>
          ))}
        </ol>
      </Block>
      <Notes notes={crop.notes} />
    </>
  );
}
