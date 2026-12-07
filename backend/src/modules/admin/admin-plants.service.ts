import { Injectable } from '@nestjs/common';
import { CatalogueReader, type CatalogueInventory } from '../catalogue';
import { SpeciesNormalizationService } from '../plant-ledger';
import {
  AdminInsightsRepository,
  type GrowingPlant,
} from './admin-insights.repository';
import {
  toCounts,
  type AdminPlantsOverview,
  type PlantGroup,
} from './views/admin-plants.view';

/** The resolver's answer when no catalogue entry fits. */
const GENERIC = new Set(['generic_perennial', 'generic_flower']);

class Tally {
  private readonly groups = new Map<string, PlantGroup>();

  add(key: string, name: string, plant: GrowingPlant): void {
    const group =
      this.groups.get(key) ??
      this.groups
        .set(key, { key, name, plants: 0, gardeners: new Set() })
        .get(key)!;
    group.plants += 1;
    group.gardeners.add(plant.user_id);
  }

  values(): PlantGroup[] {
    return [...this.groups.values()];
  }
}

/** What gardeners grow, matched to the catalogue the way the app matches it. */
@Injectable()
export class AdminPlantsService {
  constructor(
    private readonly insights: AdminInsightsRepository,
    private readonly species: SpeciesNormalizationService,
    private readonly reader: CatalogueReader,
  ) {}

  async overview(district?: string): Promise<AdminPlantsOverview> {
    const [plants, districts, resolver, inventory] = await Promise.all([
      this.insights.growingPlants(district),
      this.insights.plantDistricts(),
      this.species.resolver(),
      this.reader.inventory(),
    ]);
    const names = new CatalogueNames(inventory);
    const grown = new Tally();
    const unmatched = new Tally();
    const uncared = new Tally();
    for (const plant of plants) {
      if (plant.record_kind === 'CROP' && plant.crop_id) {
        grown.add(`crop:${plant.crop_id}`, names.crop(plant.crop_id), plant);
        continue;
      }
      const family = resolver.family(plant);
      if (GENERIC.has(family)) {
        const text = (plant.species || plant.name).trim().toLowerCase();
        unmatched.add(text, text, plant);
        continue;
      }
      grown.add(family, names.family(family), plant);
      if (plant.record_kind === 'TREE' && !names.careReviewed(family))
        uncared.add(family, names.family(family), plant);
    }
    return {
      districts,
      most_grown: toCounts(grown.values()),
      not_in_catalogue: toCounts(unmatched.values()).map((row) => ({
        ...row,
        draft_exists: names.draftCovers(row.key),
      })),
      care_not_reviewed: toCounts(uncared.values()),
    };
  }
}

/** Names and states the overview reads from the stored catalogue. */
class CatalogueNames {
  private readonly draftWords: string[];

  constructor(private readonly inv: CatalogueInventory) {
    this.draftWords = [
      ...inv.fruitTypes.flatMap((e) =>
        e.status === 'DRAFT' && e.value ? e.value.match_aliases : [],
      ),
      ...inv.perennialFlowers.flatMap((e) =>
        e.status === 'DRAFT' && e.value
          ? [e.value.name, ...e.value.aliases]
          : [],
      ),
      ...inv.crops.flatMap((e) =>
        e.status === 'DRAFT' && e.value
          ? [e.value.name, ...e.value.aliases]
          : [],
      ),
    ].map((w) => w.toLowerCase());
  }

  crop(id: string): string {
    return this.inv.crops.find((e) => e.key === id)?.value?.name ?? id;
  }

  family(family: string): string {
    return (
      this.inv.fruitPlants.find((e) => e.key === family)?.value?.display_name ??
      this.inv.perennialFlowers.find((e) => e.key === family)?.value?.name ??
      family
    );
  }

  careReviewed(family: string): boolean {
    return this.inv.treeCare.some(
      (e) => e.key === family && e.status === 'APPROVED' && e.value,
    );
  }

  /** Whether a draft entry's word stands as a whole word in `text`. */
  draftCovers(text: string): boolean {
    return this.draftWords.some((word) =>
      new RegExp(`(^|[^\\p{L}])${escape(word)}([^\\p{L}]|$)`, 'u').test(text),
    );
  }
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
