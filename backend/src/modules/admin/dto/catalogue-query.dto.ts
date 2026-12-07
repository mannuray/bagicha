import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { CatalogueStatus } from '../../catalogue';
import { PaginationQueryDto } from '../../../common/pagination';

const STATUSES: CatalogueStatus[] = ['DRAFT', 'APPROVED', 'RETIRED'];

export class CatalogueQueryDto extends PaginationQueryDto {
  /** Part of a name, alias or Hindi name, any letter case. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(STATUSES)
  status?: CatalogueStatus;
}
