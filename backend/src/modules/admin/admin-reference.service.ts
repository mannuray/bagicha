import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../common/errors';
import { CatalogueReader } from '../catalogue';
import { AdminInsightsRepository } from './admin-insights.repository';
import {
  isRegion,
  toCareStepRows,
  toMethodRows,
  toRegion,
  toRegionRows,
  type AdminCareStepRow,
  type AdminMethodRow,
  type AdminRegion,
  type AdminRegionRow,
} from './views/admin-reference.view';

export class RegionNotFoundError extends NotFoundError {
  constructor() {
    super('REGION_NOT_FOUND', 'No such region');
  }
}

/** The shared items plants hang off (regions, growing methods, care steps), for reading. */
@Injectable()
export class AdminReferenceService {
  constructor(
    private readonly insights: AdminInsightsRepository,
    private readonly reader: CatalogueReader,
  ) {}

  async regions(): Promise<AdminRegionRow[]> {
    return toRegionRows(await this.insights.gardenerPlaces());
  }

  /** `key` must be a region exactly as named (NORTH_INDIA). */
  async region(key: string): Promise<AdminRegion> {
    if (!isRegion(key)) throw new RegionNotFoundError();
    const [places, inv] = await Promise.all([
      this.insights.gardenerPlaces(),
      this.reader.inventory(),
    ]);
    return toRegion(key, places, inv);
  }

  async methods(): Promise<AdminMethodRow[]> {
    return toMethodRows(await this.reader.inventory());
  }

  async careSteps(): Promise<AdminCareStepRow[]> {
    return toCareStepRows(await this.reader.inventory());
  }
}
