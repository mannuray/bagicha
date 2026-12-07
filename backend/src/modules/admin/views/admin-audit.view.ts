import type { AuditEvent } from '@prisma/client';

/** One admin action in the console's audit log. */
export interface AdminAuditItem {
  id: string;
  at: string;
  action: string;
  /** Null once that admin has been removed. */
  admin_email: string | null;
  target_type: string;
  target_id: string;
  snapshot: unknown;
}

/** Which admin did it: the snapshot names them, or (for a sign-in) the target is the admin. */
export function adminIdOf(event: AuditEvent): string | null {
  if (event.target_type === 'admin') return event.target_id;
  const snapshot = event.snapshot as { admin_id?: unknown } | null;
  return typeof snapshot?.admin_id === 'string' ? snapshot.admin_id : null;
}

export function toAdminAuditItem(
  event: AuditEvent,
  adminEmail: string | null,
): AdminAuditItem {
  return {
    id: event.id,
    at: event.created_at.toISOString(),
    action: event.action,
    admin_email: adminEmail,
    target_type: event.target_type,
    target_id: event.target_id,
    snapshot: event.snapshot,
  };
}
