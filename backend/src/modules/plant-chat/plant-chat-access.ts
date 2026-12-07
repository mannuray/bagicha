import type { User } from '@prisma/client';

/** User messages a gardener may send per India calendar day. */
export const PLANT_CHAT_DAILY_LIMIT = 40;
/** Photos per message. */
export const PLANT_CHAT_MAX_PHOTOS = 3;
/** Most recent turns sent to the AI (plus the chat's first message). */
export const PLANT_CHAT_HISTORY_TURNS = 20;

/**
 * The one rule for "may this user use plant chat". Today: the allow-list.
 * When payments arrive, a paid check joins it here and nowhere else.
 */
export function canUsePlantChat(
  user: Pick<User, 'id'>,
  allowedIds: ReadonlySet<string>,
): boolean {
  return allowedIds.has(user.id);
}

/** Parses PLANT_CHAT_ALLOWED_USERS: comma-separated user ids. */
export function allowedPlantChatUsers(
  raw: string | undefined,
): ReadonlySet<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id.length > 0),
  );
}
