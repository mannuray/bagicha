import { Injectable } from '@nestjs/common';
import type { AuditEvent } from '@prisma/client';
import {
  toPage,
  toSkipTake,
  type Page,
  type PageQuery,
} from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_AUDIT_ACTIONS, type AdminAuditAction } from './admin-actions';

/** Reads the admins' audit events (never the gardeners'). Insert-only table: no writes here. */
@Injectable()
export class AdminAuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async page(
    action: AdminAuditAction | undefined,
    page: PageQuery,
  ): Promise<Page<AuditEvent>> {
    const where = { action: action ?? { in: [...ADMIN_AUDIT_ACTIONS] } };
    const [items, total] = await Promise.all([
      this.prisma.auditEvent.findMany({
        where,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        ...toSkipTake(page),
      }),
      this.prisma.auditEvent.count({ where }),
    ]);
    return toPage(items, total, page);
  }
}
