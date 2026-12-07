import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../common/errors';
import { toPage, type Page, type PageQuery } from '../../common/pagination';
import { CatalogueReader, type CatalogueStatus } from '../catalogue';
import { isCatalogueKind } from './catalogue-kinds';
import {
  shelfOf,
  toEntry,
  toSummary,
  type AdminCatalogueEntry,
  type AdminCatalogueRow,
  type AdminCatalogueSummary,
} from './views/admin-catalogue.view';

export class CatalogueEntryNotFoundError extends NotFoundError {
  constructor() {
    super('CATALOGUE_ENTRY_NOT_FOUND', 'No such catalogue entry');
  }
}

/** The plant catalogue as stored, drafts included, for reading in the console. */
@Injectable()
export class AdminCatalogueService {
  constructor(private readonly reader: CatalogueReader) {}

  async summary(): Promise<AdminCatalogueSummary> {
    return toSummary(await this.reader.inventory());
  }

  /** One list, filtered in memory: the catalogue is a few hundred rows. */
  async list(
    kind: string,
    filter: { q?: string; status?: CatalogueStatus },
    page: PageQuery,
  ): Promise<Page<AdminCatalogueRow>> {
    if (!isCatalogueKind(kind)) throw new CatalogueEntryNotFoundError();
    const needle = filter.q?.trim().toLowerCase();
    const rows = shelfOf(kind, await this.reader.inventory())
      .filter((i) => !filter.status || i.row.status === filter.status)
      .filter(
        (i) => !needle || i.words.some((w) => w.toLowerCase().includes(needle)),
      )
      .map((i) => i.row);
    const start = (page.page - 1) * page.page_size;
    return toPage(rows.slice(start, start + page.page_size), rows.length, page);
  }

  async entry(kind: string, key: string): Promise<AdminCatalogueEntry> {
    if (!isCatalogueKind(kind)) throw new CatalogueEntryNotFoundError();
    const inventory = await this.reader.inventory();
    const found = shelfOf(kind, inventory).find((i) => i.row.key === key);
    if (!found) throw new CatalogueEntryNotFoundError();
    return toEntry(kind, found.checked, inventory);
  }
}
