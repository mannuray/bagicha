import { Module } from '@nestjs/common';
import { CatalogueReader } from './catalogue-reader';
import { CatalogueRepository } from './catalogue.repository';
import { CatalogueStore } from './catalogue.store';

/** The plant catalogue: its tables and, for readers, the loaded catalogue. */
@Module({
  providers: [CatalogueRepository, CatalogueStore, CatalogueReader],
  exports: [CatalogueRepository, CatalogueStore, CatalogueReader],
})
export class CatalogueModule {}
