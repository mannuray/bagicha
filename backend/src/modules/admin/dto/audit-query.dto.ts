import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination';
import { ADMIN_AUDIT_ACTIONS, type AdminAuditAction } from '../admin-actions';

export class AuditQueryDto extends PaginationQueryDto {
  /** One admin action; missing = all of them. */
  @IsOptional()
  @IsIn(ADMIN_AUDIT_ACTIONS)
  action?: AdminAuditAction;

  override page_size: number = 50;
}
