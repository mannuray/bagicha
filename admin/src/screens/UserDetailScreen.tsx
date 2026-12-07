import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useApi } from '../lib/api-client';
import { ApiError } from '../lib/errors';
import { formatAgo, formatDate } from '../lib/format';
import { messageFor } from '../lib/messages';
import { queryKeys } from '../lib/queries';
import { adminUserDetailSchema, type AdminUserDetail } from '../lib/schemas';
import { ConfirmButton, ErrorState, Icon, Loading } from '../ui';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1">
      <span className="font-label text-xs font-bold uppercase tracking-wider text-on-surface-variant">{label}</span>
      <span className="font-body text-sm text-on-surface">{children}</span>
    </div>
  );
}

function paidStatus(u: AdminUserDetail): string {
  if (u.subscription_tier === 'FREE') return 'Free';
  return u.premium_expires_at ? `Premium until ${formatDate(u.premium_expires_at)}` : 'Premium';
}

function Details({ user }: { user: AdminUserDetail }) {
  return (
    <div className="grid grid-cols-1 gap-5 rounded-3xl bg-surface-container-lowest p-6 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Email">{user.email ?? 'No email'}</Field>
      <Field label="District">{user.district ?? '—'}</Field>
      <Field label="Region">{user.region_cluster ?? '—'}</Field>
      <Field label="Joined">{formatDate(user.created_at)}</Field>
      <Field label="Last seen">{formatAgo(user.last_seen_at, new Date())}</Field>
      <Field label="Plants">
        {user.plants_growing} growing, {user.plants_ended} ended
      </Field>
      <Field label="Paid">{paidStatus(user)}</Field>
      <Field label="Waiting to be deleted">{user.deletion_due_at ? `Due ${formatDate(user.deletion_due_at)}` : 'No'}</Field>
      <Field label="Plant chat">{user.plant_chat ? 'Chat on' : 'Chat off'}</Field>
    </div>
  );
}

function Actions({ user }: { user: AdminUserDetail }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const path = `/admin/users/${user.id}`;
  const plantChat = useMutation({
    mutationFn: (enabled: boolean) => api.send('PUT', `${path}/plant-chat`, { enabled }, adminUserDetailSchema),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.user(user.id), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.users });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
  const signOut = useMutation({ mutationFn: () => api.post(`${path}/sign-out`) });
  const failed = plantChat.error ?? signOut.error;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-6">
        <ConfirmButton variant="primary" disabled={plantChat.isPending} onConfirm={() => plantChat.mutate(!user.plant_chat)}>
          {user.plant_chat ? 'Turn plant chat off' : 'Turn plant chat on'}
        </ConfirmButton>
        <ConfirmButton variant="danger" disabled={signOut.isPending} onConfirm={() => signOut.mutate()}>
          Sign out everywhere
        </ConfirmButton>
      </div>
      {signOut.isSuccess && <p className="font-body text-sm text-primary">Signed out on every device</p>}
      {failed && (
        <p role="alert" className="font-body text-sm text-error">
          {messageFor(failed)}
        </p>
      )}
    </div>
  );
}

/** One gardener's account: details, counts, plant chat switch and sign-out. Nothing private. */
export function UserDetailScreen() {
  const { userId = '' } = useParams();
  const api = useApi();
  const user = useQuery({
    queryKey: queryKeys.user(userId),
    queryFn: () => api.get(`/admin/users/${userId}`, adminUserDetailSchema),
  });
  const notFound = user.error instanceof ApiError && (user.error.status === 404 || user.error.status === 400);
  return (
    <section className="flex flex-col gap-6">
      <Link to="/users" className="flex items-center gap-1 font-label text-sm text-on-surface-variant">
        <Icon name="arrow_back" className="text-[18px]" />
        Gardeners
      </Link>
      {user.isPending && <Loading />}
      {notFound && <ErrorState message="No such gardener" />}
      {user.isError && !notFound && <ErrorState message={messageFor(user.error)} onRetry={() => void user.refetch()} />}
      {user.data && (
        <>
          <h1 className="font-headline text-2xl font-bold text-primary">{user.data.name ?? 'No name'}</h1>
          <Details user={user.data} />
          <Actions user={user.data} />
        </>
      )}
    </section>
  );
}
