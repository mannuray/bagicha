/** The catalogue lists the console shows, as they appear in its URLs. */
export const CATALOGUE_KINDS = [
  'crops',
  'flowers',
  'fruit-types',
  'perennial-flowers',
  'season-guide',
  'advice',
] as const;
export type CatalogueKind = (typeof CATALOGUE_KINDS)[number];

export function isCatalogueKind(value: string): value is CatalogueKind {
  return (CATALOGUE_KINDS as readonly string[]).includes(value);
}
