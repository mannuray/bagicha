import { Injectable } from '@nestjs/common';
import type { User } from '@prisma/client';
import { NotFoundError } from '../../common/errors';
import { mapPage, type Page, type PageQuery } from '../../common/pagination';
import { TransactionRunner } from '../../common/prisma/transaction';
import { AuditAction, AuditService } from '../audit';
import { UserRepository } from '../user';
import { AdminInsightsRepository } from './admin-insights.repository';
import {
  toAdminUserDetail,
  toAdminUserRow,
  type AdminUserDetail,
  type AdminUserRow,
} from './views/admin-user.view';

const userNotFound = () =>
  new NotFoundError('USER_NOT_FOUND', 'No such account');

/** What an admin can see and do about gardener accounts. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly users: UserRepository,
    private readonly insights: AdminInsightsRepository,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  async search(
    q: string | undefined,
    page: PageQuery,
  ): Promise<Page<AdminUserRow>> {
    const found = await this.users.searchPage(q?.trim() || undefined, page);
    return mapPage(found, toAdminUserRow);
  }

  async detail(userId: string): Promise<AdminUserDetail> {
    const user = await this.users.findById(userId);
    if (!user) throw userNotFound();
    return this.toDetail(user);
  }

  /** Turns plant chat on or off for one account, with an audit entry naming the admin. */
  async setPlantChat(
    adminId: string,
    userId: string,
    enabled: boolean,
  ): Promise<AdminUserDetail> {
    const user = await this.transactions.run(async (tx) => {
      const updated = await this.users.setPlantChatAccess(userId, enabled, tx);
      if (!updated) throw userNotFound();
      await this.audit.record(
        {
          actorUserId: null,
          action: AuditAction.PLANT_CHAT_ACCESS_CHANGED,
          targetType: 'user',
          targetId: userId,
          snapshot: { admin_id: adminId, enabled },
        },
        tx,
      );
      return updated;
    });
    return this.toDetail(user);
  }

  /** Ends every sign-in of the account (as the app's own sign-out does), audited. */
  async signOut(adminId: string, userId: string): Promise<void> {
    await this.transactions.run(async (tx) => {
      if (!(await this.users.findById(userId, tx))) throw userNotFound();
      await this.users.bumpTokenVersion(userId, tx);
      await this.audit.record(
        {
          actorUserId: null,
          action: AuditAction.ADMIN_SIGNED_OUT_USER,
          targetType: 'user',
          targetId: userId,
          snapshot: { admin_id: adminId },
        },
        tx,
      );
    });
  }

  private async toDetail(user: User): Promise<AdminUserDetail> {
    return toAdminUserDetail(user, await this.insights.plantCounts(user.id));
  }
}
