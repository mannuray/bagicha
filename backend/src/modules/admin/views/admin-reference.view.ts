import { RegionCluster } from '@prisma/client';
import type {
  CatalogueInventory,
  CatalogueStatus,
  ClimateGroup,
  CropSeed,
  Journey,
  TreeCareSeed,
} from '../../catalogue';
import { climateGroupFor } from '../../plant-ledger';
import { DISTRICTS, regionFor } from '../../regions';
import type { GardenerPlace } from '../admin-insights.repository';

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

/** Gardeners per region, resolving each group's district once. */
function gardenersByRegion(
  places: GardenerPlace[],
): Map<RegionCluster, number> {
  const counts = new Map<RegionCluster, number>();
  for (const p of places) {
    const region = regionFor(p);
    counts.set(region, (counts.get(region) ?? 0) + p.count);
  }
  return counts;
}

function rowOf(
  region: RegionCluster,
  gardeners: Map<RegionCluster, number>,
): AdminRegionRow & { state_list: AdminRegion['state_list'] } {
  const state_list = statesOf(region);
  return {
    key: region,
    climate_group: climateGroupFor(region),
    states: state_list.length,
    districts: state_list.reduce((n, s) => n + s.districts.length, 0),
    gardeners: gardeners.get(region) ?? 0,
    state_list,
  };
}

/** Every region, in enum order, with how many gardeners it holds. */
export function toRegionRows(places: GardenerPlace[]): AdminRegionRow[] {
  const gardeners = gardenersByRegion(places);
  return REGIONS.map((region) => {
    const { state_list: _states, ...row } = rowOf(region, gardeners);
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
    ...rowOf(region, gardenersByRegion(places)),
    fruit_types: shownCare(inv).flatMap(([family, { value, status }]) => {
      const here = careIn(value, region);
      return here
        ? [{ key: family, name: nameOf(family), status, ...here }]
        : [];
    }),
    season_guide: guide ? { key: guide.key, status: guide.status } : null,
  };
}

/** A vegetable or seasonal flower that uses a method or care step. */
export interface AdminUsedBy {
  key: string;
  name: string;
  kind: 'crops' | 'flowers';
  status: CatalogueStatus;
}

export interface AdminMethodRow {
  key: string;
  status: CatalogueStatus;
  readable: boolean;
  label: string | null;
  journey: Journey | null;
  short: string | null;
  material: string | null;
  used_by: AdminUsedBy[];
}

export interface AdminCareStepRow {
  key: string;
  status: CatalogueStatus;
  readable: boolean;
  title: string | null;
  label_title: string | null;
  used_by: AdminUsedBy[];
}

/** Readable crop rows that `uses` picks, as links. */
function usedBy(
  inv: CatalogueInventory,
  uses: (crop: CropSeed) => boolean,
): AdminUsedBy[] {
  return inv.crops.flatMap((c) =>
    c.value && uses(c.value)
      ? [
          {
            key: c.key,
            name: c.value.name,
            kind: c.value.kind === 'FLOWER' ? 'flowers' : 'crops',
            status: c.status,
          },
        ]
      : [],
  );
}

/** Every growing method, in catalogue order, with the crops using it. */
export function toMethodRows(inv: CatalogueInventory): AdminMethodRow[] {
  return inv.methods.map((m) => ({
    key: m.key,
    status: m.status,
    readable: m.value !== null,
    label: m.value?.label ?? null,
    journey: m.value?.journey ?? null,
    short: m.value?.short ?? null,
    material: m.value?.material ?? null,
    used_by: m.value ? usedBy(inv, (c) => c.method === m.key) : [],
  }));
}

/** Every care step, in catalogue order, with the crops using it. */
export function toCareStepRows(inv: CatalogueInventory): AdminCareStepRow[] {
  return inv.careSteps.map((s) => ({
    key: s.key,
    status: s.status,
    readable: s.value !== null,
    title: s.value?.title ?? null,
    label_title: s.value?.label_title ?? null,
    used_by: s.value
      ? usedBy(inv, (c) => c.care.some((step) => step.key === s.key))
      : [],
  }));
}
