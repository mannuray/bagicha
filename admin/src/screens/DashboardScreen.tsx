import { useQuery } from '@tanstack/react-query';
import { useApi } from '../lib/api-client';
import { messageFor } from '../lib/messages';
import { queryKeys } from '../lib/queries';
import { dashboardSchema } from '../lib/schemas';
import { ErrorState, Loading } from '../ui';

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1 rounded-3xl bg-surface-container-lowest p-5 shadow-sm">
      <span className="font-label text-xs font-bold uppercase tracking-wider text-on-surface-variant">{label}</span>
      <span className="font-headline text-3xl font-bold text-primary">{value}</span>
    </div>
  );
}

/** How Budtale is doing, in numbers. */
export function DashboardScreen() {
  const api = useApi();
  const dashboard = useQuery({ queryKey: queryKeys.dashboard, queryFn: () => api.get('/admin/dashboard', dashboardSchema) });
  const d = dashboard.data;
  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-headline text-2xl font-bold text-primary">Dashboard</h1>
      {dashboard.isPending && <Loading />}
      {dashboard.isError && <ErrorState message={messageFor(dashboard.error)} onRetry={() => void dashboard.refetch()} />}
      {d && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Tile label="Gardeners" value={d.gardeners.total} />
          <Tile label="New this week" value={d.gardeners.new_7d} />
          <Tile label="Active this week" value={d.gardeners.active_7d} />
          <Tile label="Waiting to be deleted" value={d.gardeners.pending_deletion} />
          <Tile label="Plants growing" value={d.plants_growing} />
          <Tile label="Scans this week" value={d.scans_7d} />
          <Tile label="Plant chat on" value={d.plant_chat.users_on} />
          <Tile label="Chat messages today" value={d.plant_chat.messages_today} />
        </div>
      )}
    </section>
  );
}
