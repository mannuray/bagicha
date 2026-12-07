import type { User } from '@prisma/client';

/** A gardener in the admin list: enough to pick the right person, nothing private. */
export interface AdminUserRow {
  id: string;
  email: string | null;
  name: string | null;
  district: string | null;
  created_at: string;
  last_seen_at: string | null;
  plant_chat: boolean;
}

/** One gardener's admin page: account details and counts, never their content. */
export interface AdminUserDetail extends AdminUserRow {
  region_cluster: User['region_cluster'];
  plants_growing: number;
  plants_ended: number;
  subscription_tier: User['subscription_tier'];
  premium_expires_at: string | null;
  deletion_due_at: string | null;
}

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

export function toAdminUserRow(user: User): AdminUserRow {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    district: user.district,
    created_at: user.created_at.toISOString(),
    last_seen_at: iso(user.last_seen_at),
    plant_chat: user.plant_chat_access,
  };
}

export function toAdminUserDetail(
  user: User,
  plants: { growing: number; ended: number },
): AdminUserDetail {
  return {
    ...toAdminUserRow(user),
    region_cluster: user.region_cluster,
    plants_growing: plants.growing,
    plants_ended: plants.ended,
    subscription_tier: user.subscription_tier,
    premium_expires_at: iso(user.premium_expires_at),
    deletion_due_at: iso(user.deletion_due_at),
  };
}
