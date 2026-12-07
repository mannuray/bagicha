import { z } from 'zod';

export const catalogueStatusSchema = z.enum(['DRAFT', 'APPROVED', 'RETIRED']);
export type CatalogueStatus = z.infer<typeof catalogueStatusSchema>;
export const journeySchema = z.enum(['NURSERY', 'DIRECT', 'PLANT']);
export type Journey = z.infer<typeof journeySchema>;

/** GET /admin/catalogue */
export const catalogueSummarySchema = z.object({
  version: z.number(),
  counts: z.record(catalogueStatusSchema, z.number()),
});

/** A row of GET /admin/catalogue/:kind */
export const catalogueRowSchema = z.object({
  key: z.string(),
  name: z.string(),
  hindi_name: z.string().nullable(),
  family: z.string().nullable(),
  journey: journeySchema.nullable(),
  status: catalogueStatusSchema,
  readable: z.boolean(),
});
export type CatalogueRow = z.infer<typeof catalogueRowSchema>;

const range = z.tuple([z.number(), z.number()]);
const groups = <T extends z.ZodType>(item: T) =>
  z.object({ PLAINS: z.array(item), PENINSULAR: z.array(item), HILLS: z.array(item) });
const notes = z.string().nullable().optional();

export const cropEntrySchema = z.looseObject({
  id: z.string(),
  kind: z.enum(['CROP', 'FLOWER']),
  name: z.string(),
  aliases: z.array(z.string()),
  family: z.string(),
  windows: groups(range),
  germination_days: range,
  transplant_after_days: range.nullable(),
  days_to_first_harvest: range,
  harvest_by_group: z.record(z.string(), range).optional(),
  harvest_span_days: z.number(),
  thin_after_days: z.number().nullable(),
  succession_every_days: z.number().nullable(),
  care: z.array(z.object({ key: z.string(), after: z.enum(['SOWING', 'TRANSPLANTING']), days: z.number(), title: z.string(), label_title: z.string() })),
  method: z.object({ key: z.string(), journey: journeySchema, label: z.string(), short: z.string(), material: z.string().nullable() }).nullable(),
  tags: z.array(z.string()),
  guide: z.looseObject({ plants_for_family_of_4: z.string(), container: z.string(), spacing_cm: range }),
  scientific_name: z.string(),
  description: z.string(),
  sun: z.enum(['FULL', 'PARTIAL']),
  hi: z
    .looseObject({
      name: z.string().optional(),
      description: z.string().optional(),
      container: z.string().optional(),
      plants_for_family_of_4: z.string().optional(),
    })
    .optional(),
  notes,
});
export type CropEntry = z.infer<typeof cropEntrySchema>;

const anchorSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('CALENDAR'), from: range, to: range }),
  z.object({ kind: z.literal('FROM_PLANTING'), fromDays: z.number(), toDays: z.number() }),
  z.object({ kind: z.literal('FROM_CHOICE'), choice: z.string(), fromDays: z.number(), toDays: z.number() }),
]);
export type Anchor = z.infer<typeof anchorSchema>;
const treeCareItemSchema = z.looseObject({ key: z.string(), title: z.string(), category: z.string(), when: anchorSchema });
export type TreeCareItem = z.infer<typeof treeCareItemSchema>;
const regionCareSchema = z.union([
  z.object({ sameAs: z.string() }),
  z.looseObject({ items: z.array(treeCareItemSchema) }),
]);
export type RegionCare = z.infer<typeof regionCareSchema>;
const regionsSchema = z.record(z.string(), regionCareSchema);

export const fruitTypeEntrySchema = z.object({
  type: z.looseObject({
    key: z.string(),
    match_aliases: z.array(z.string()),
    life: z.looseObject({ first_fruit_months: range, productive_until_months: range, lifespan_months: range }),
    cycle_start_month: z.number().optional(),
    notes,
  }),
  varieties: z.array(
    z.object({
      key: z.string(),
      display_name: z.string(),
      variety: z.string().nullable(),
      hindi_name: z.string().nullable(),
      regions: z.array(z.string()),
      status: catalogueStatusSchema,
    }),
  ),
  care: z
    .looseObject({
      family: z.string(),
      sources: z.array(z.string()),
      regions: regionsSchema,
      pendingRegions: z.array(z.string()).optional(),
      kinds: z
        .array(
          z.looseObject({
            key: z.string(),
            grownIn: z.array(z.string()),
            regions: regionsSchema,
            pendingRegions: z.array(z.string()).optional(),
          }),
        )
        .optional(),
      status: catalogueStatusSchema,
    })
    .nullable(),
  care_reviewed: z.boolean(),
});
export type FruitTypeEntry = z.infer<typeof fruitTypeEntrySchema>;

export const perennialFlowerEntrySchema = z.looseObject({
  family: z.string(),
  name: z.string(),
  aliases: z.array(z.string()),
  bloom: groups(range),
  care: groups(z.looseObject({ key: z.string(), month: z.number(), title: z.string(), category: z.string() })),
  first_bloom_months: range,
  lifespan_months: range,
  hi: z.looseObject({ name: z.string().optional() }).optional(),
  notes,
});
export type PerennialFlowerEntry = z.infer<typeof perennialFlowerEntrySchema>;

export const seasonGuideEntrySchema = z.object({
  region: z.string(),
  months: z.array(
    z.looseObject({
      season: z.string(),
      headline: z.string(),
      points: z.array(z.string()),
      hi: z.looseObject({ headline: z.string().optional(), points: z.array(z.string()).optional() }).optional(),
    }),
  ),
  notes,
});
export type SeasonGuideEntry = z.infer<typeof seasonGuideEntrySchema>;

export const adviceEntrySchema = z.object({ key: z.string(), en: z.string(), hi: z.string().optional(), notes });
export type AdviceEntry = z.infer<typeof adviceEntrySchema>;

/** GET /admin/catalogue/:kind/:key; `entry` is checked by the kind's own schema. */
export const catalogueEntrySchema = z.discriminatedUnion('readable', [
  z.object({ key: z.string(), kind: z.string(), status: catalogueStatusSchema, readable: z.literal(true), entry: z.unknown() }),
  z.object({ key: z.string(), kind: z.string(), status: catalogueStatusSchema, readable: z.literal(false), problems: z.array(z.string()) }),
]);

const plantCountSchema = z.object({ key: z.string(), name: z.string(), plants: z.number(), gardeners: z.number() });
export type PlantCount = z.infer<typeof plantCountSchema>;

/** GET /admin/plants/overview */
export const plantsOverviewSchema = z.object({
  districts: z.array(z.string()),
  most_grown: z.array(plantCountSchema),
  not_in_catalogue: z.array(plantCountSchema.extend({ draft_exists: z.boolean() })),
  care_not_reviewed: z.array(plantCountSchema),
});
