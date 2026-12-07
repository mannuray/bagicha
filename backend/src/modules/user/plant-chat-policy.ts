import type { User } from '@prisma/client';

/**
 * The one rule for "may this user use plant chat". Today: an admin turned it on
 * for the account. When payments arrive, a paid check joins it here and nowhere else.
 */
export function canUsePlantChat(
  user: Pick<User, 'plant_chat_access'>,
): boolean {
  return user.plant_chat_access;
}
