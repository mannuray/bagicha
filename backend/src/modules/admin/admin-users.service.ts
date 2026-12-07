import { Injectable } from '@nestjs/common';
import type { User } from '@prisma/client';
import { NotFoundError } from '../../common/errors';
import { TransactionRunner } from '../../common/prisma/transaction';
import { AuditAction, AuditService } from '../audit';
import { UserRepository } from '../user';

/** An app account as an admin sees it: enough to pick the right person, nothing more. */
export interface AdminUserView {
  id: string;
  email: string | null;
  name: string | null;
  plant_chat: boolean;
  created_at: string;
}

function toAdminUserView(user: User): AdminUserView {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    plant_chat: user.plant_chat_access,
    created_at: user.created_at.toISOString(),
  };
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly users: UserRepository,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  async findByEmail(email: string): Promise<{ items: AdminUserView[] }> {
    const users = await this.users.findByEmail(email);
    return { items: users.map(toAdminUserView) };
  }

  /** Turns plant chat on or off for one account, with an audit entry naming the admin. */
  async setPlantChat(
    adminId: string,
    userId: string,
    enabled: boolean,
  ): Promise<AdminUserView> {
    const user = await this.transactions.run(async (tx) => {
      const updated = await this.users.setPlantChatAccess(userId, enabled, tx);
      if (!updated) {
        throw new NotFoundError('USER_NOT_FOUND', 'No such account');
      }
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
    return toAdminUserView(user);
  }
}
