import type { User } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { ValidationError } from '../../common/errors';
import { parseMediaKey } from '../media';
import { UserRepository } from './user.repository';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { type UserView } from './user-view';
import { UserViews } from './user-views';
import { Clock } from '../../common/time';

@Injectable()
export class UserService {
  constructor(
    private readonly users: UserRepository,
    private readonly views: UserViews,
    private readonly clock: Clock,
  ) {}

  /** The signed-in user as the app sees them; the app reloads it to pick up changes made elsewhere. */
  async me(user: User): Promise<UserView> {
    await this.users.touchLastSeen(user.id, this.clock.now());
    return this.views.of(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<UserView> {
    if (dto.avatar_key) assertOwnAvatar(userId, dto.avatar_key);
    const user = await this.users.updateProfile(userId, {
      name: dto.name,
      latitude: dto.latitude,
      longitude: dto.longitude,
      district: dto.district,
      region_cluster: dto.region_cluster,
      garden_types: dto.garden_types ?? undefined,
      language_pref: dto.language_pref ?? undefined,
      avatar_key: dto.avatar_key,
      reminder_morning_min: dto.reminder_morning_min,
      reminder_evening_min: dto.reminder_evening_min,
    });
    return this.views.of(user);
  }
}

/** A profile photo must be an avatar image this user uploaded. */
function assertOwnAvatar(userId: string, key: string): void {
  const parsed = parseMediaKey(key);
  if (parsed?.kind !== 'avatar' || parsed.ownerId !== userId) {
    throw new ValidationError(
      'AVATAR_KEY_INVALID',
      'avatar_key must be your own avatar upload',
    );
  }
}
