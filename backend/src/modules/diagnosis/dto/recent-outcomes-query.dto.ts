import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

/** How many recent diagnoses to list; larger asks are capped at RECENT_OUTCOMES_MAX. */
export class RecentOutcomesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit: number = 5;
}
