/** The catalogue lists, as the API names them, with their tab labels. */
export const KINDS = [
  { kind: 'crops', label: 'Vegetables' },
  { kind: 'flowers', label: 'Seasonal flowers' },
  { kind: 'fruit-types', label: 'Fruit trees' },
  { kind: 'perennial-flowers', label: 'Perennial flowers' },
  { kind: 'season-guide', label: 'Season tips' },
  { kind: 'advice', label: 'Advice' },
] as const;
export type CatalogueKind = (typeof KINDS)[number]['kind'];

export function kindFrom(value: string | null | undefined): CatalogueKind {
  return KINDS.find((k) => k.kind === value)?.kind ?? 'crops';
}

export const JOURNEY_WORDS = { NURSERY: 'Nursery', DIRECT: 'Direct', PLANT: 'Plant' } as const;

export function isKind(value: string | undefined): value is CatalogueKind {
  return KINDS.some((k) => k.kind === value);
}
