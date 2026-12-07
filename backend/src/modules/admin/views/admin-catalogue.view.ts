import type {
  CatalogueInventory,
  CatalogueStatus,
  CheckedEntry,
  CropSeed,
  FruitTypeSeed,
  Journey,
} from '../../catalogue';
import type { CatalogueKind } from '../catalogue-kinds';

/** One line of a catalogue list. */
export interface AdminCatalogueRow {
  key: string;
  name: string;
  hindi_name: string | null;
  family: string | null;
  journey: Journey | null;
  status: CatalogueStatus;
  readable: boolean;
}

export interface AdminCatalogueSummary {
  version: number;
  counts: Record<CatalogueStatus, number>;
}

export type AdminCatalogueEntry =
  | {
      key: string;
      kind: CatalogueKind;
      status: CatalogueStatus;
      readable: true;
      entry: unknown;
    }
  | {
      key: string;
      kind: CatalogueKind;
      status: CatalogueStatus;
      readable: false;
      problems: string[];
    };

/** A list line plus the words a search may match. */
export interface ShelfItem {
  checked: CheckedEntry<unknown>;
  row: AdminCatalogueRow;
  words: string[];
}

export function toSummary(inv: CatalogueInventory): AdminCatalogueSummary {
  const counts: Record<CatalogueStatus, number> = {
    DRAFT: 0,
    APPROVED: 0,
    RETIRED: 0,
  };
  const tables = [
    inv.crops,
    inv.methods,
    inv.careSteps,
    inv.fruitTypes,
    inv.fruitPlants,
    inv.perennialFlowers,
    inv.treeCare,
    inv.seasonGuide,
    inv.advice,
  ];
  for (const table of tables) for (const e of table) counts[e.status] += 1;
  return { version: inv.version, counts };
}

function unreadableRow(e: CheckedEntry<unknown>): AdminCatalogueRow {
  return {
    key: e.key,
    name: e.key,
    hindi_name: null,
    family: null,
    journey: null,
    status: e.status,
    readable: false,
  };
}

function item(
  e: CheckedEntry<unknown>,
  fields: Omit<AdminCatalogueRow, 'key' | 'status' | 'readable'> | null,
  aliases: string[] = [],
): ShelfItem {
  if (!fields) return { checked: e, row: unreadableRow(e), words: [e.key] };
  const row = { key: e.key, status: e.status, readable: true, ...fields };
  return {
    checked: e,
    row,
    words: [
      e.key,
      row.name,
      ...(row.hindi_name ? [row.hindi_name] : []),
      ...aliases,
    ],
  };
}

/** How one kind is listed and opened; a new kind is one more entry in KINDS. */
interface KindView {
  shelf(inv: CatalogueInventory): ShelfItem[];
  entry(value: never, inv: CatalogueInventory): unknown;
}

const plainFields = (name: string) => ({
  name,
  hindi_name: null,
  family: null,
  journey: null,
});

function cropShelf(wanted: 'CROP' | 'FLOWER') {
  return (inv: CatalogueInventory): ShelfItem[] => {
    const journeys = new Map(
      inv.methods.flatMap((m) =>
        m.value ? [[m.key, m.value.journey] as const] : [],
      ),
    );
    return inv.crops
      .filter((e) => (e.value?.kind ?? rawKind(inv, e.key)) === wanted)
      .map((e) =>
        item(
          e,
          e.value && {
            name: e.value.name,
            hindi_name: e.value.hi?.name ?? null,
            family: e.value.family,
            journey: journeys.get(e.value.method) ?? null,
          },
          e.value?.aliases,
        ),
      );
  };
}

const asIs = (value: { status: CatalogueStatus }) => withoutStatus(value);

const KINDS: Record<CatalogueKind, KindView> = {
  crops: { shelf: cropShelf('CROP'), entry: cropEntry },
  flowers: { shelf: cropShelf('FLOWER'), entry: cropEntry },
  'fruit-types': {
    shelf: (inv) =>
      inv.fruitTypes.map((e) => {
        const plain = plainEntry(inv, e.key);
        return item(
          e,
          e.value && {
            ...plainFields(plain?.display_name ?? e.key),
            hindi_name: plain?.hi?.display_name ?? null,
          },
          e.value?.match_aliases,
        );
      }),
    entry: fruitTypeEntry,
  },
  'perennial-flowers': {
    shelf: (inv) =>
      inv.perennialFlowers.map((e) =>
        item(
          e,
          e.value && {
            ...plainFields(e.value.name),
            hindi_name: e.value.hi?.name ?? null,
          },
          e.value?.aliases,
        ),
      ),
    entry: asIs,
  },
  'season-guide': {
    shelf: (inv) =>
      inv.seasonGuide.map((e) => item(e, e.value && plainFields(e.key))),
    entry: asIs,
  },
  advice: {
    shelf: (inv) =>
      inv.advice.map((e) => item(e, e.value && plainFields(e.key))),
    entry: asIs,
  },
};

/** The lines of one list, in catalogue order. */
export function shelfOf(
  kind: CatalogueKind,
  inv: CatalogueInventory,
): ShelfItem[] {
  return KINDS[kind].shelf(inv);
}

/** A crop row that can't be read still sorts by the kind column the reader kept. */
function rawKind(inv: CatalogueInventory, key: string): string | undefined {
  return inv.cropKinds[key];
}

function plainEntry(inv: CatalogueInventory, family: string) {
  return inv.fruitPlants.find((p) => p.key === family)?.value ?? null;
}

function withoutStatus<T extends { status: CatalogueStatus }>(
  value: T,
): Omit<T, 'status'> {
  const { status: _status, ...rest } = value;
  return rest;
}

function cropEntry(crop: CropSeed, inv: CatalogueInventory) {
  const method = inv.methods.find((m) => m.key === crop.method)?.value;
  return {
    ...withoutStatus(crop),
    method: method
      ? {
          key: method.key,
          journey: method.journey,
          label: method.label,
          short: method.short,
          material: method.material,
        }
      : null,
    care: crop.care.map((step) => {
      const words = inv.careSteps.find((c) => c.key === step.key)?.value;
      return {
        ...step,
        title: words?.title ?? step.key,
        label_title: words?.label_title ?? step.key,
      };
    }),
  };
}

function fruitTypeEntry(type: FruitTypeSeed, inv: CatalogueInventory) {
  const care = inv.treeCare.filter((c) => c.key === type.key && c.value);
  const shown = care.find((c) => c.status === 'APPROVED') ?? care[0];
  return {
    type: withoutStatus(type),
    varieties: inv.fruitPlants.flatMap((p) =>
      p.value && p.value.species_family === type.key
        ? [
            {
              key: p.key,
              display_name: p.value.display_name,
              variety: p.value.variety,
              hindi_name: p.value.hi?.display_name ?? null,
              regions: p.value.regions,
              status: p.status,
            },
          ]
        : [],
    ),
    care: shown?.value ? { ...shown.value } : null,
    care_reviewed: care.some((c) => c.status === 'APPROVED'),
  };
}

/** One entry, laid out for reading. */
export function toEntry(
  kind: CatalogueKind,
  checked: CheckedEntry<unknown>,
  inv: CatalogueInventory,
): AdminCatalogueEntry {
  const head = { key: checked.key, kind, status: checked.status };
  if (!checked.value)
    return { ...head, readable: false, problems: checked.problems };
  const entry = KINDS[kind].entry(checked.value as never, inv);
  return { ...head, readable: true, entry };
}
