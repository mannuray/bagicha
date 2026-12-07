import { AuditAction } from '../audit';

/** The only audit actions the console shows: the admins' own. Gardeners' events can hold private content. */
export const ADMIN_AUDIT_ACTIONS = [
  AuditAction.ADMIN_SIGNED_IN,
  AuditAction.PLANT_CHAT_ACCESS_CHANGED,
  AuditAction.ADMIN_SIGNED_OUT_USER,
] as const;

export type AdminAuditAction = (typeof ADMIN_AUDIT_ACTIONS)[number];
