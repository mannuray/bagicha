import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { useApi } from '../lib/api-client';
import { formatDateTime } from '../lib/format';
import { messageFor } from '../lib/messages';
import { queryKeys } from '../lib/queries';
import { adminAuditItemSchema, type AdminAuditItem } from '../lib/schemas';
import { ErrorState, Loading, Pager, SelectField } from '../ui';

/** The admin actions the log holds, in plain words. Matches the backend's ADMIN_AUDIT_ACTIONS. */
const ACTIONS: Record<string, string> = {
  ADMIN_SIGNED_IN: 'Admin signed in',
  PLANT_CHAT_ACCESS_CHANGED: 'Plant chat changed',
  ADMIN_SIGNED_OUT_USER: 'Gardener signed out',
};
const FILTERS = [{ value: '', label: 'All admin actions' }, ...Object.entries(ACTIONS).map(([value, label]) => ({ value, label }))];
const COLUMNS = ['Time', 'Action', 'Admin', 'Target', 'Details'];

function details(item: AdminAuditItem): string {
  const snapshot = item.snapshot as { enabled?: unknown } | null;
  if (item.action === 'PLANT_CHAT_ACCESS_CHANGED' && typeof snapshot?.enabled === 'boolean') {
    return snapshot.enabled ? 'Turned on' : 'Turned off';
  }
  return '—';
}

function Target({ item }: { item: AdminAuditItem }) {
  if (item.target_type === 'user') {
    return (
      <Link to={`/users/${item.target_id}`} className="font-bold text-primary underline-offset-2 hover:underline">
        Gardener
      </Link>
    );
  }
  return <>Admin</>;
}

/** What admins did, newest first, 50 a page. Read-only. */
export function AuditScreen() {
  const api = useApi();
  const [paging, setPaging] = useState({ action: '', page: 1 });
  const { action, page } = paging;
  const audit = useQuery({
    queryKey: queryKeys.audit(action, page),
    queryFn: () => api.getPage('/admin/audit', adminAuditItemSchema, { action, page }),
    placeholderData: keepPreviousData,
  });
  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-headline text-2xl font-bold text-primary">Audit log</h1>
      <div className="max-w-xs">
        <SelectField label="Action" options={FILTERS} value={action} onChange={(e) => setPaging({ action: e.target.value, page: 1 })} />
      </div>
      {audit.isPending && <Loading />}
      {audit.isError && <ErrorState message={messageFor(audit.error)} onRetry={() => void audit.refetch()} />}
      {audit.data && audit.data.items.length === 0 && (
        <p className="py-10 text-center font-body text-sm text-on-surface-variant">No admin actions yet</p>
      )}
      {audit.data && audit.data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-3xl bg-surface-container-lowest shadow-sm">
            <table className="w-full text-left font-body text-sm text-on-surface">
              <thead>
                <tr>
                  {COLUMNS.map((c) => (
                    <th key={c} scope="col" className="px-3 py-3 font-label text-xs uppercase tracking-wider text-on-surface-variant">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {audit.data.items.map((item) => (
                  <tr key={item.id} className="border-t border-outline-variant/40">
                    <td className="px-3 py-3 whitespace-nowrap">{formatDateTime(item.at)}</td>
                    <td className="px-3 py-3">{ACTIONS[item.action] ?? item.action}</td>
                    <td className="px-3 py-3">{item.admin_email ?? 'Removed admin'}</td>
                    <td className="px-3 py-3">
                      <Target item={item} />
                    </td>
                    <td className="px-3 py-3">{details(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager meta={audit.data.pagination} onPage={(p) => setPaging({ action, page: p })} />
        </>
      )}
    </section>
  );
}
