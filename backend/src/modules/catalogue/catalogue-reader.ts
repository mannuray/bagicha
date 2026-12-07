import { Injectable } from '@nestjs/common';
import { CatalogueRepository } from './catalogue.repository';
import type { AdviceSeed } from './domain/advice';
import { adviceSeedSchema } from './domain/advice';
import { checkEntries, type CheckedEntry } from './domain/entry-check';
import {
  careStepSeedSchema,
  cropSeedSchema,
  fruitPlantSeedSchema,
  fruitTypeSeedSchema,
  methodSeedSchema,
  perennialFlowerSeedSchema,
} from './domain/schemas';
import type { SeasonGuideSeed } from './domain/season-guide';
import { seasonGuideSeedSchema } from './domain/season-guide.schema';
import type { TreeCareSeed } from './domain/tree-care';
import { treeCareSeedSchema } from './domain/tree-care.schema';
import type {
  CareStepSeed,
  CropSeed,
  FruitPlantSeed,
  FruitTypeSeed,
  MethodSeed,
  PerennialFlowerSeed,
} from './domain/types';

/** Every catalogue row in Neon, drafts included, each checked on its own. */
export interface CatalogueInventory {
  version: number;
  /** Each crop row's kind column (CROP or FLOWER), kept even when the row can't be read. */
  cropKinds: Record<string, 'CROP' | 'FLOWER'>;
  crops: CheckedEntry<CropSeed>[];
  methods: CheckedEntry<MethodSeed>[];
  careSteps: CheckedEntry<CareStepSeed>[];
  fruitTypes: CheckedEntry<FruitTypeSeed>[];
  fruitPlants: CheckedEntry<FruitPlantSeed>[];
  perennialFlowers: CheckedEntry<PerennialFlowerSeed>[];
  treeCare: CheckedEntry<TreeCareSeed>[];
  seasonGuide: CheckedEntry<SeasonGuideSeed>[];
  advice: CheckedEntry<AdviceSeed>[];
}

const byKey = (row: Record<string, unknown>) => String(row.key);
const by = (field: string) => (row: Record<string, unknown>) =>
  String(row[field]);

/** Reads the catalogue as stored, for looking at it, never for serving gardeners. */
@Injectable()
export class CatalogueReader {
  constructor(private readonly repo: CatalogueRepository) {}

  async inventory(): Promise<CatalogueInventory> {
    const [version, seed] = await Promise.all([
      this.repo.version(),
      this.repo.loadSeed(['DRAFT', 'APPROVED', 'RETIRED']),
    ]);
    return {
      version,
      cropKinds: Object.fromEntries(
        seed.crops.map((crop) => [crop.id, crop.kind]),
      ),
      crops: checkEntries(seed.crops, cropSeedSchema, by('id')),
      methods: checkEntries(seed.methods, methodSeedSchema, byKey),
      careSteps: checkEntries(seed.careSteps, careStepSeedSchema, byKey),
      fruitTypes: checkEntries(seed.fruitTypes, fruitTypeSeedSchema, byKey),
      fruitPlants: checkEntries(seed.fruitPlants, fruitPlantSeedSchema, byKey),
      perennialFlowers: checkEntries(
        seed.perennialFlowers,
        perennialFlowerSeedSchema,
        by('family'),
      ),
      treeCare: checkEntries(seed.treeCare, treeCareSeedSchema, by('family')),
      seasonGuide: checkEntries(
        seed.seasonGuide,
        seasonGuideSeedSchema,
        by('region'),
      ),
      advice: checkEntries(seed.advice, adviceSeedSchema, byKey),
    };
  }
}
