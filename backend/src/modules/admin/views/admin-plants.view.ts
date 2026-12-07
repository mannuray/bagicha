/** One line of the overview: counts only, never who. */
export interface AdminPlantCount {
  key: string;
  name: string;
  plants: number;
  gardeners: number;
}

export interface AdminPlantsOverview {
  districts: string[];
  most_grown: AdminPlantCount[];
  not_in_catalogue: Array<AdminPlantCount & { draft_exists: boolean }>;
  care_not_reviewed: AdminPlantCount[];
}

/** Plants of one kind, with the gardeners who grow them (kept only to count them). */
export interface PlantGroup {
  key: string;
  name: string;
  plants: number;
  gardeners: Set<string>;
}

/** Most plants first, then by name. */
export function toCounts(groups: Iterable<PlantGroup>): AdminPlantCount[] {
  return [...groups]
    .map((g) => ({
      key: g.key,
      name: g.name,
      plants: g.plants,
      gardeners: g.gardeners.size,
    }))
    .sort((a, b) => b.plants - a.plants || a.name.localeCompare(b.name));
}
