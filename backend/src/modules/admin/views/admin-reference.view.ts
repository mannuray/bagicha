import { RegionCluster } from '@prisma/client';
import type {
  CatalogueInventory,
  CatalogueStatus,
  ClimateGroup,
  TreeCareSeed,
} from '../../catalogue';
import { climateGroupFor } from '../../plant-ledger';
import { DISTRICTS, regionFor } from '../../regions';

/** Where a gardener's profile places them: what `regionFor` reads. */
export interface GardenerPlace {
  region_cluster: RegionCluster | null;
  district: string | null;
}

export interface AdminRegionRow {
  key: RegionCluster;
  climate_group: ClimateGroup;
  states: number;
  districts: number;
  gardeners: number;
}

export interface AdminRegion extends AdminRegionRow {
  state_list: Array<{ name: string; districts: string[] }>;
  fruit_types: Array<{
    key: string;
    name: string;
    status: CatalogueStatus;
    same_as: RegionCluster | null;
  }>;
  season_guide: { key: string; status: CatalogueStatus } | null;
}

export const REGIONS = Object.values(RegionCluster);

export function isRegion(key: string): key is RegionCluster {
  return (REGIONS as string[]).includes(key);
}

const byName = (a: string, b: string) => a.localeCompare(b);

/** A region's offered districts, grouped by state, both sorted by name. */
function statesOf(region: RegionCluster): AdminRegion['state_list'] {
  const states = new Map<string, string[]>();
  for (const d of DISTRICTS) {
    if (d.region !== region || d.selectable === false) continue;
    states.set(d.state, [...(states.get(d.state) ?? []), d.name]);
  }
  return [...states.entries()]
    .map(([name, districts]) => ({ name, districts: districts.sort(byName) }))
    .sort((a, b) => byName(a.name, b.name));
}

function rowOf(
  region: RegionCluster,
  places: GardenerPlace[],
): AdminRegionRow & { state_list: AdminRegion['state_list'] } {
  const state_list = statesOf(region);
  return {
    key: region,
    climate_group: climateGroupFor(region),
    states: state_list.length,
    districts: state_list.reduce((n, s) => n + s.districts.length, 0),
    gardeners: places.filter((p) => regionFor(p) === region).length,
    state_list,
  };
}

/** Every region, in enum order, with how many gardeners it holds. */
export function toRegionRows(places: GardenerPlace[]): AdminRegionRow[] {
  return REGIONS.map((region) => {
    const { state_list: _states, ...row } = rowOf(region, places);
    return row;
  });
}

/** A family's care in a region: its own calendar, a borrowed one, or none. */
function careIn(
  care: TreeCareSeed,
  region: RegionCluster,
): { same_as: RegionCluster | null } | null {
  const own = care.regions[region];
  if (own) return { same_as: 'sameAs' in own ? own.sameAs : null };
  const inKind = care.kinds?.some((k) => k.regions[region]);
  return inKind ? { same_as: null } : null;
}

/** The approved row of each family's tree care, else its first readable one. */
function shownCare(inv: CatalogueInventory) {
  const shown = new Map<
    string,
    { value: TreeCareSeed; status: CatalogueStatus }
  >();
  for (const c of inv.treeCare) {
    if (!c.value) continue;
    const had = shown.get(c.key);
    if (!had || (had.status !== 'APPROVED' && c.status === 'APPROVED'))
      shown.set(c.key, { value: c.value, status: c.status });
  }
  return [...shown.entries()];
}

/** One region, with its states, the fruit trees cared for there and its season tips. */
export function toRegion(
  region: RegionCluster,
  places: GardenerPlace[],
  inv: CatalogueInventory,
): AdminRegion {
  const nameOf = (family: string) =>
    inv.fruitPlants.find((p) => p.key === family)?.value?.display_name ??
    family;
  const guide = inv.seasonGuide.find((g) => g.key === region);
  return {
    ...rowOf(region, places),
    fruit_types: shownCare(inv).flatMap(([family, { value, status }]) => {
      const here = careIn(value, region);
      return here
        ? [{ key: family, name: nameOf(family), status, ...here }]
        : [];
    }),
    season_guide: guide ? { key: guide.key, status: guide.status } : null,
  };
}
