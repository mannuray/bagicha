import { z } from 'zod';

/** GET /admin/dashboard */
export const dashboardSchema = z.object({
  gardeners: z.object({ total: z.number(), new_7d: z.number(), pending_deletion: z.number(), active_7d: z.number() }),
  plants_growing: z.number(),
  scans_7d: z.number(),
  plant_chat: z.object({ users_on: z.number(), messages_today: z.number() }),
});
export type Dashboard = z.infer<typeof dashboardSchema>;

/** A row of GET /admin/users */
export const adminUserRowSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  name: z.string().nullable(),
  district: z.string().nullable(),
  created_at: z.string(),
  last_seen_at: z.string().nullable(),
  plant_chat: z.boolean(),
});
export type AdminUserRow = z.infer<typeof adminUserRowSchema>;

/** GET /admin/users/:id, and the answer to PUT .../plant-chat */
export const adminUserDetailSchema = adminUserRowSchema.extend({
  region_cluster: z.string().nullable(),
  plants_growing: z.number(),
  plants_ended: z.number(),
  subscription_tier: z.string(),
  premium_expires_at: z.string().nullable(),
  deletion_due_at: z.string().nullable(),
});
export type AdminUserDetail = z.infer<typeof adminUserDetailSchema>;

/** A row of GET /admin/audit */
export const adminAuditItemSchema = z.object({
  id: z.string(),
  at: z.string(),
  action: z.string(),
  admin_email: z.string().nullable(),
  target_type: z.string(),
  target_id: z.string(),
  snapshot: z.unknown(),
});
export type AdminAuditItem = z.infer<typeof adminAuditItemSchema>;
