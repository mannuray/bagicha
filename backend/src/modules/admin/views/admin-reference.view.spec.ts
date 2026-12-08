import type { CatalogueInventory } from '../../catalogue';
import { toRegion, toRegionRows } from './admin-reference.view';

const EMPTY: CatalogueInventory = {
  version: 1,
  cropKinds: {},
  crops: [],
  methods: [],
  careSteps: [],
  fruitTypes: [],
  fruitPlants: [],
  perennialFlowers: [],
  treeCare: [],
  seasonGuide: [],
  advice: [],
};

describe('admin reference regions', () => {
  it('adds up gardeners counted per region and district', () => {
    const rows = toRegionRows([
      { region_cluster: null, district: 'Patna', count: 3 },
      { region_cluster: 'SOUTH_DECCAN', district: 'Patna', count: 2 },
      { region_cluster: null, district: null, count: 1 },
    ]);
    const gardeners = (key: string) =>
      rows.find((r) => r.key === key)?.gardeners;
    expect(gardeners('EAST_INDIA')).toBe(3);
    expect(gardeners('SOUTH_DECCAN')).toBe(2);
    expect(gardeners('NORTH_INDIA')).toBe(1);
  });

  it('shows an empty region as zeros with no tree care and no season tips', () => {
    const region = toRegion('HILLS_COOL', [], EMPTY);
    expect(region).toMatchObject({
      key: 'HILLS_COOL',
      climate_group: 'HILLS',
      gardeners: 0,
      fruit_types: [],
      season_guide: null,
    });
  });
});
