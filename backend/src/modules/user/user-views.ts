import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { User } from '@prisma/client';
import {
  allowedPlantChatUsers,
  canUsePlantChat,
} from '../plant-chat/plant-chat-access';
import { toUserView, type UserFeatures, type UserView } from './user-view';

/** Builds the client's view of a user, with the features this server turns on for them. */
@Injectable()
export class UserViews {
  constructor(private readonly config: ConfigService) {}

  featuresOf(user: Pick<User, 'id'>): UserFeatures {
    // Read per call so a changed allow-list applies without a restart.
    const allowed = allowedPlantChatUsers(
      this.config.get<string>('PLANT_CHAT_ALLOWED_USERS'),
    );
    return { plant_chat: canUsePlantChat(user, allowed) };
  }

  of(user: User): UserView {
    return toUserView(user, this.featuresOf(user));
  }
}
