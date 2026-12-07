import type { DashboardCounts } from '../admin-insights.repository';

/** The dashboard as the console shows it: numbers only. */
export type AdminDashboardView = DashboardCounts;

export function toAdminDashboardView(
  counts: DashboardCounts,
): AdminDashboardView {
  return {
    gardeners: {
      total: counts.gardeners.total,
      new_7d: counts.gardeners.new_7d,
      pending_deletion: counts.gardeners.pending_deletion,
      active_7d: counts.gardeners.active_7d,
    },
    plants_growing: counts.plants_growing,
    scans_7d: counts.scans_7d,
    plant_chat: {
      users_on: counts.plant_chat.users_on,
      messages_today: counts.plant_chat.messages_today,
    },
  };
}
