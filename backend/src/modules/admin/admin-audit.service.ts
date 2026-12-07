import { Injectable } from '@nestjs/common';
import type { Page, PageQuery } from '../../common/pagination';
import type { AdminAuditAction } from './admin-actions';
import { AdminAuditRepository } from './admin-audit.repository';
import { AdminRepository } from './admin.repository';
import {
  adminIdOf,
  toAdminAuditItem,
  type AdminAuditItem,
} from './views/admin-audit.view';

/** The admins' audit log, with each entry's admin named by email. */
@Injectable()
export class AdminAuditService {
  constructor(
    private readonly events: AdminAuditRepository,
    private readonly admins: AdminRepository,
  ) {}

  async page(
    action: AdminAuditAction | undefined,
    page: PageQuery,
  ): Promise<Page<AdminAuditItem>> {
    const found = await this.events.page(action, page);
    const ids = [
      ...new Set(found.items.map(adminIdOf).filter((id) => id !== null)),
    ];
    const emails = new Map(
      (await this.admins.findManyByIds(ids)).map((a) => [a.id, a.email]),
    );
    return {
      items: found.items.map((event) => {
        const adminId = adminIdOf(event);
        return toAdminAuditItem(
          event,
          adminId ? (emails.get(adminId) ?? null) : null,
        );
      }),
      pagination: found.pagination,
    };
  }
}
