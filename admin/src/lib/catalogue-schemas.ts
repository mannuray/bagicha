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
