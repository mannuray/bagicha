import { z } from 'zod';
import { catalogueStatusSchema } from './catalogue-schemas';

const climateGroup = z.enum(['PLAINS', 'PENINSULAR', 'HILLS']);
const journey = z.enum(['NURSERY', 'DIRECT', 'PLANT']);

export const regionRowSchema = z.looseObject({
  key: z.string(),
  climate_group: climateGroup,
  states: z.number(),
  districts: z.number(),
  gardeners: z.number(),
});
export type RegionRow = z.infer<typeof regionRowSchema>;

export const regionSchema = regionRowSchema.extend({
  state_list: z.array(z.looseObject({ name: z.string(), districts: z.array(z.string()) })),
  fruit_types: z.array(
    z.looseObject({ key: z.string(), name: z.string(), status: catalogueStatusSchema, same_as: z.string().nullable() }),
  ),
  season_guide: z.looseObject({ key: z.string(), status: catalogueStatusSchema }).nullable(),
});
export type Region = z.infer<typeof regionSchema>;

const usedBySchema = z.looseObject({
  key: z.string(),
  name: z.string(),
  kind: z.enum(['crops', 'flowers']),
  status: catalogueStatusSchema,
});
export type UsedBy = z.infer<typeof usedBySchema>;

export const methodRowSchema = z.looseObject({
  key: z.string(),
  status: catalogueStatusSchema,
  readable: z.boolean(),
  label: z.string().nullable(),
  journey: journey.nullable(),
  short: z.string().nullable(),
  material: z.string().nullable(),
  used_by: z.array(usedBySchema),
});
export type MethodRow = z.infer<typeof methodRowSchema>;

export const careStepRowSchema = z.looseObject({
  key: z.string(),
  status: catalogueStatusSchema,
  readable: z.boolean(),
  title: z.string().nullable(),
  label_title: z.string().nullable(),
  used_by: z.array(usedBySchema),
});
export type CareStepRow = z.infer<typeof careStepRowSchema>;
