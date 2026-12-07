import { Injectable } from '@nestjs/common';
import type { User } from '@prisma/client';
import { canUsePlantChat } from './plant-chat-policy';
import { toUserView, type UserFeatures, type UserView } from './user-view';

/** Builds the client's view of a user, with the features this server turns on for them. */
@Injectable()
export class UserViews {
  featuresOf(user: Pick<User, 'plant_chat_access'>): UserFeatures {
    return { plant_chat: canUsePlantChat(user) };
  }

  of(user: User): UserView {
    return toUserView(user, this.featuresOf(user));
  }
}
