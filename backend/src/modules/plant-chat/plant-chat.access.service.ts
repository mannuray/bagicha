import { Injectable } from '@nestjs/common';
import { ForbiddenError, RateLimitedError } from '../../common/errors';
import { istDayStart, nextIstMidnight } from '../../common/time/ist';
import { canUsePlantChat, UserRepository } from '../user';
import { PLANT_CHAT_DAILY_LIMIT } from './plant-chat-access';
import { PlantChatRepository } from './plant-chat.repository';

/** Server-side gate for every plant-chat write: allowed at all, and under today's limit. */
@Injectable()
export class PlantChatAccess {
  constructor(
    private readonly users: UserRepository,
    private readonly chats: PlantChatRepository,
  ) {}

  /** Read fresh on every call, so an admin's change applies at once. */
  async allowed(userId: string): Promise<boolean> {
    const user = await this.users.findById(userId);
    return user !== null && canUsePlantChat(user);
  }

  async assertCanUse(userId: string): Promise<void> {
    if (!(await this.allowed(userId))) {
      throw new ForbiddenError(
        'PLANT_CHAT_NOT_ALLOWED',
        'Plant chat is not available for this account',
      );
    }
  }

  async assertUnderDailyLimit(userId: string, now: Date): Promise<void> {
    const sent = await this.chats.countUserTurnsSince(userId, istDayStart(now));
    if (sent >= PLANT_CHAT_DAILY_LIMIT) {
      throw new RateLimitedError(
        'PLANT_CHAT_DAILY_LIMIT',
        `You've used today's ${PLANT_CHAT_DAILY_LIMIT} messages`,
        { resets_at: nextIstMidnight(now).toISOString() },
      );
    }
  }
}
