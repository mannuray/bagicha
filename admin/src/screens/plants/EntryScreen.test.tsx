import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, fail, ok, server } from '../../test/msw';
import { renderApp } from '../../test/render';

const TOMATO = {
  key: 'tomato',
  kind: 'crops',
  status: 'APPROVED',
  readable: true,
  entry: {
    id: 'tomato',
    kind: 'CROP',
    name: 'Tomato',
    aliases: ['tamatar'],
    family: 'Solanaceae',
    windows: { PLAINS: [[6, 7], [10, 11]], PENINSULAR: [[6, 8]], HILLS: [[3, 4]] },
    germination_days: [5, 10],
    transplant_after_days: [25, 30],
    days_to_first_harvest: [60, 80],
    harvest_span_days: 60,
    thin_after_days: null,
    succession_every_days: null,
    care: [{ key: 'stake', after: 'TRANSPLANTING', days: 20, title: 'Stake the {name} plants', label_title: 'Stake' }],
    method: { key: 'NURSERY_TRANSPLANT', journey: 'NURSERY', label: 'Nursery, then transplant', short: 'nursery', material: null },
    tags: ['container'],
    guide: { plants_for_family_of_4: '4 plants', container: '12-inch pot', spacing_cm: [45, 60] },
    scientific_name: 'Solanum lycopersicum',
    description: 'A summer fruit-vegetable.',
    sun: 'FULL',
    hi: { name: 'टमाटर' },
    notes: 'Windows from ICAR-IIVR.',
  },
};

const MANGO = {
  key: 'mango',
  kind: 'fruit-types',
  status: 'APPROVED',
  readable: true,
  entry: {
    type: {
      key: 'mango',
      match_aliases: ['mango', 'aam'],
      life: { first_fruit_months: [36, 60], productive_until_months: [480, 720], lifespan_months: [720, 1200], note_key: null },
      cycle_start_month: 11,
      notes: null,
    },
    varieties: [
      { key: 'mango:malda', display_name: 'Mango (Malda)', variety: 'malda', hindi_name: 'आम (मालदा)', regions: ['east_india'], status: 'APPROVED' },
    ],
    care: {
      family: 'mango',
      sources: ['https://example.test/mango'],
      grownIn: ['NORTH_INDIA', 'EAST_INDIA'],
      regions: {
        NORTH_INDIA: {
          items: [
            { key: 'feed', title: 'Feed after harvest', category: 'FEEDING', stages: ['BEARING'], when: { kind: 'CALENDAR', from: [7, 1], to: [7, 31] }, organic: 'FYM', why: 'x' },
            { key: 'young', title: 'Water the sapling', category: 'WATERING', stages: ['SAPLING'], when: { kind: 'FROM_PLANTING', fromDays: 0, toDays: 30 }, organic: 'water', why: 'x' },
          ],
          phases: [],
        },
        EAST_INDIA: { sameAs: 'NORTH_INDIA' },
      },
      pendingRegions: ['WEST_INDIA'],
      status: 'APPROVED',
    },
    care_reviewed: true,
  },
};

/** A key number tile, found by its label. */
const stat = (label: string) => screen.getByRole('group', { name: label });
/** The value beside a fact's label. */
const fact = (label: string, scope: HTMLElement = document.body) =>
  within(scope).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;

const entryAt = (kind: string, key: string, body: unknown) =>
  server.use(http.get(`${API}/admin/catalogue/${kind}/${key}`, () => body as never));

describe('catalogue entry', () => {
  it('lays out a vegetable for reading', async () => {
    entryAt('crops', 'tomato', ok(TOMATO));
    renderApp('/plants/crops/tomato');
    expect(await screen.findByRole('heading', { name: 'Tomato' })).toBeInTheDocument();
    expect(screen.getByText('Vegetable')).toBeInTheDocument();
    expect(screen.getByText('टमाटर')).toHaveAttribute('lang', 'hi');
    expect(screen.getByText('Solanum lycopersicum')).toBeInTheDocument();
    for (const group of ['Plains', 'Peninsular', 'Hills']) expect(screen.getByText(group)).toBeInTheDocument();
    expect(screen.getAllByLabelText('Jun: sow').length).toBeGreaterThan(0);
    expect(within(stat('To sprout')).getByText('5–10 days')).toBeInTheDocument();
    expect(within(stat('Transplant')).getByText('25–30 days')).toBeInTheDocument();
    expect(within(stat('First harvest')).getByText('60–80 days')).toBeInTheDocument();
    expect(within(stat('Harvest for')).getByText('60 days')).toBeInTheDocument();
    expect(fact('Family')).toBe('Solanaceae');
    expect(fact('Method')).toBe('Nursery, then transplant');
    expect(fact('Spacing')).toBe('45–60 cm');
    const care = screen.getByRole('list', { name: 'Care steps' });
    expect(within(care).getByText('Day 20')).toBeInTheDocument();
    expect(within(care).getByText('after transplanting')).toBeInTheDocument();
    expect(within(care).getByText('Stake the tomato plants')).toBeInTheDocument();
    expect(screen.getByText('Windows from ICAR-IIVR.')).toBeInTheDocument();
  });

  it('marks a draft as not shown to gardeners', async () => {
    entryAt('crops', 'tomato', ok({ ...TOMATO, status: 'DRAFT' }));
    renderApp('/plants/crops/tomato');
    expect(await screen.findByText('Draft — not shown to gardeners yet')).toBeInTheDocument();
  });

  it('lays out a fruit tree with its varieties and care calendar', async () => {
    entryAt('fruit-types', 'mango', ok(MANGO));
    renderApp('/plants/fruit-types/mango');
    expect(await screen.findByRole('heading', { name: 'mango' })).toBeInTheDocument();
    expect(screen.getByText('Fruit tree')).toBeInTheDocument();
    expect(within(stat('First fruit')).getByText('36–60 months')).toBeInTheDocument();
    expect(within(stat('Fruiting year starts')).getByText('November')).toBeInTheDocument();
    const varieties = screen.getByRole('table', { name: 'Varieties' });
    expect(within(varieties).getByText('Mango (Malda)')).toBeInTheDocument();
    expect(within(varieties).getByText('आम (मालदा)')).toBeInTheDocument();
    const north = screen.getByRole('region', { name: 'North India' });
    expect(within(north).getByText('Jul')).toBeInTheDocument();
    expect(within(north).getByText('Feed after harvest')).toBeInTheDocument();
    expect(within(north).getByText('Timed from planting')).toBeInTheDocument();
    expect(within(north).getByText('Days 0–30 after planting: Water the sapling')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'East India' })).getByText('Same as North India')).toBeInTheDocument();
    expect(screen.getByText('Waiting for reviewed care: West India')).toBeInTheDocument();
  });

  it('says when a fruit tree has no reviewed care', async () => {
    entryAt('fruit-types', 'mango', ok({ ...MANGO, entry: { ...MANGO.entry, care: null, care_reviewed: false } }));
    renderApp('/plants/fruit-types/mango');
    expect(await screen.findByText('Care not reviewed yet')).toBeInTheDocument();
  });

  it('lays out a perennial flower', async () => {
    entryAt('perennial-flowers', 'rose', ok({
      key: 'rose', kind: 'perennial-flowers', status: 'APPROVED', readable: true,
      entry: {
        family: 'rose', name: 'Rose', aliases: ['gulab'],
        bloom: { PLAINS: [[11, 3]], PENINSULAR: [[10, 2]], HILLS: [[4, 6]] },
        care: { PLAINS: [{ key: 'prune', month: 10, title: 'Prune the rose', category: 'PRUNING' }], PENINSULAR: [], HILLS: [] },
        first_bloom_months: [3, 6], lifespan_months: [60, 120], note_key: null, hi: { name: 'गुलाब' }, notes: null,
      },
    }));
    renderApp('/plants/perennial-flowers/rose');
    expect(await screen.findByRole('heading', { name: 'Rose' })).toBeInTheDocument();
    expect(screen.getAllByLabelText('Dec: bloom').length).toBeGreaterThan(0);
    const plains = screen.getByRole('region', { name: 'Plains care' });
    expect(within(plains).getByText('Oct')).toBeInTheDocument();
    expect(within(plains).getByText('Prune the rose')).toBeInTheDocument();
    expect(within(stat('First flowers')).getByText('3–6 months')).toBeInTheDocument();
    expect(screen.getByText('गुलाब')).toHaveAttribute('lang', 'hi');
  });

  it('lays out a region’s season tips', async () => {
    const months = Array.from({ length: 12 }, (_, i) => ({ season: 'Winter', headline: `Tip ${i + 1}`, points: [`Point ${i + 1}`] }));
    entryAt('season-guide', 'NORTH_INDIA', ok({ key: 'NORTH_INDIA', kind: 'season-guide', status: 'APPROVED', readable: true, entry: { region: 'NORTH_INDIA', months, notes: null } }));
    renderApp('/plants/season-guide/NORTH_INDIA');
    expect(await screen.findByRole('heading', { name: 'North India' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Dec' })).getByText('Tip 12')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Jan' })).getByText('Point 1')).toBeInTheDocument();
  });

  it('shows advice in English and Hindi', async () => {
    entryAt('advice', 'a.b', ok({ key: 'a.b', kind: 'advice', status: 'APPROVED', readable: true, entry: { key: 'a.b', en: 'Water deeply.', hi: 'गहरा पानी दें।', notes: null } }));
    renderApp('/plants/advice/a.b');
    expect(await screen.findByText('Water deeply.')).toBeInTheDocument();
    expect(screen.getByText('गहरा पानी दें।')).toHaveAttribute('lang', 'hi');
  });

  it('explains an entry it cannot read', async () => {
    entryAt('crops', 'zz', ok({ key: 'zz', kind: 'crops', status: 'DRAFT', readable: false, problems: ['windows: Required', 'name: Required'] }));
    renderApp('/plants/crops/zz');
    expect(await screen.findByText("Can't be read")).toBeInTheDocument();
    expect(screen.getByText('windows: Required')).toBeInTheDocument();
    expect(screen.getByText('name: Required')).toBeInTheDocument();
  });

  it('says when there is no such entry', async () => {
    entryAt('crops', 'nope', fail(404, 'CATALOGUE_ENTRY_NOT_FOUND'));
    renderApp('/plants/crops/nope');
    expect(await screen.findByText('No such catalogue entry')).toBeInTheDocument();
  });

  it('shows the Hindi wording, per-group harvest and the method words of a vegetable', async () => {
    entryAt('crops', 'tomato', ok({
      ...TOMATO,
      entry: {
        ...TOMATO.entry,
        harvest_by_group: { PENINSULAR: [50, 70] },
        method: { ...TOMATO.entry.method, material: 'seedlings' },
        hi: { name: 'टमाटर', description: 'गर्मी की सब्ज़ी', container: '12 इंच का गमला', plants_for_family_of_4: '4 पौधे' },
      },
    }));
    renderApp('/plants/crops/tomato');
    expect(await screen.findByText('गर्मी की सब्ज़ी')).toHaveAttribute('lang', 'hi');
    expect(screen.getByText('12 इंच का गमला')).toHaveAttribute('lang', 'hi');
    expect(screen.getByText('4 पौधे')).toHaveAttribute('lang', 'hi');
    expect(within(stat('First harvest, Peninsular')).getByText('50–70 days')).toBeInTheDocument();
    expect(fact('Short name')).toBe('nursery');
    expect(fact('Starts from')).toBe('seedlings');
  });

  it('shows Hindi season points', async () => {
    const months = Array.from({ length: 12 }, (_, i) => ({ season: 'Winter', headline: `Tip ${i + 1}`, points: ['Water less'], hi: { headline: 'कम पानी', points: ['पानी कम दें'] } }));
    entryAt('season-guide', 'NORTH_INDIA', ok({ key: 'NORTH_INDIA', kind: 'season-guide', status: 'APPROVED', readable: true, entry: { region: 'NORTH_INDIA', months, notes: null } }));
    renderApp('/plants/season-guide/NORTH_INDIA');
    expect((await screen.findAllByText('पानी कम दें')).length).toBe(12);
  });

  it('shows each care item with its dates', async () => {
    entryAt('fruit-types', 'mango', ok(MANGO));
    renderApp('/plants/fruit-types/mango');
    const north = await screen.findByRole('region', { name: 'North India' });
    expect(within(north).getByText('1 Jul – 31 Jul')).toBeInTheDocument();
  });

  it('shows where each kind of a fruit is grown and which regions still wait', async () => {
    entryAt('fruit-types', 'citrus', ok({
      ...MANGO,
      key: 'citrus',
      entry: {
        ...MANGO.entry,
        type: { ...MANGO.entry.type, key: 'citrus' },
        care: {
          family: 'citrus', sources: [], grownIn: [], regions: {}, status: 'APPROVED',
          kinds: [{ key: 'lime', words: ['lime'], grownIn: ['NORTH_INDIA', 'WEST_INDIA'], regions: { NORTH_INDIA: { items: [], phases: [] } }, pendingRegions: ['WEST_INDIA'] }],
        },
      },
    }));
    renderApp('/plants/fruit-types/citrus');
    const lime = await screen.findByRole('region', { name: 'Lime' });
    expect(within(lime).getByText('Grown in: North India, West India')).toBeInTheDocument();
    expect(within(lime).getByText('Waiting for reviewed care: West India')).toBeInTheDocument();
  });

  it('says there is no such entry for an unknown kind', async () => {
    entryAt('crops', 'tomato', ok(TOMATO));
    renderApp('/plants/bogus/tomato');
    expect(await screen.findByText('No such catalogue entry')).toBeInTheDocument();
  });
});
