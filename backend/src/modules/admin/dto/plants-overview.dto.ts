import { IsOptional, IsString, MaxLength } from 'class-validator';

export class PlantsOverviewQueryDto {
  /** A gardener's district; missing = everywhere. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  district?: string;
}
