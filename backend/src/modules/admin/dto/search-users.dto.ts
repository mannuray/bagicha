import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination';

export class SearchUsersQueryDto extends PaginationQueryDto {
  /** Part of an email or name; empty or missing = everyone. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
