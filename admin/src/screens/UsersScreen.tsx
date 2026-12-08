import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { useApi } from '../lib/api-client';
import { formatAgo, formatDate } from '../lib/format';
import { messageFor } from '../lib/messages';
import { queryKeys } from '../lib/queries';
import { adminUserRowSchema, type AdminUserRow } from '../lib/schemas';
import { useDebounced } from '../lib/use-debounced';
import { ErrorState, Loading, Pager, TextField, ViewLink } from '../ui';

const COLUMNS = ['Name', 'Email', 'District', 'Joined', 'Last seen', 'Plant chat'];

function Row({ user, now }: { user: AdminUserRow; now: Date }) {
  return (
    <tr className="border-t border-outline-variant/40">
      <td className="px-3 py-3">
        <Link to={`/users/${user.id}`} className="font-bold text-primary underline-offset-2 hover:underline">
          {user.name ?? 'No name'}
        </Link>
      </td>
      <td className="px-3 py-3">{user.email ?? 'No email'}</td>
      <td className="px-3 py-3">{user.district ?? '—'}</td>
      <td className="px-3 py-3 whitespace-nowrap">{formatDate(user.created_at)}</td>
      <td className="px-3 py-3 whitespace-nowrap">{formatAgo(user.last_seen_at, now)}</td>
      <td className="px-3 py-3 whitespace-nowrap">{user.plant_chat ? 'Chat on' : 'Chat off'}</td>
      <td className="px-3 py-3 text-right">
        <ViewLink to={`/users/${user.id}`} name={user.name ?? 'No name'} />
      </td>
    </tr>
  );
}

/** Find a gardener by email or name, newest first, 20 a page. */
export function UsersScreen() {
  const api = useApi();
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 300);
  // The page belongs to the search it was chosen for; a new search starts at page 1.
  const [paging, setPaging] = useState({ q: '', page: 1 });
  const page = paging.q === q ? paging.page : 1;
  const users = useQuery({
    queryKey: queryKeys.usersPage(q, page),
    queryFn: () => api.getPage('/admin/users', adminUserRowSchema, { q, page }),
    placeholderData: keepPreviousData,
  });
  const now = new Date();
  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-headline text-2xl font-bold text-primary">Gardeners</h1>
      <div className="max-w-md">
        <TextField label="Search by email or name" type="search" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      {users.isPending && <Loading />}
      {users.isError && <ErrorState message={messageFor(users.error)} onRetry={() => void users.refetch()} />}
      {users.data && users.data.items.length === 0 && (
        <p className="py-10 text-center font-body text-sm text-on-surface-variant">No gardeners match</p>
      )}
      {users.data && users.data.items.length > 0 && (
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
                  <th scope="col" className="px-3 py-3">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.data.items.map((u) => (
                  <Row key={u.id} user={u} now={now} />
                ))}
              </tbody>
            </table>
          </div>
          <Pager meta={users.data.pagination} onPage={(p) => setPaging({ q, page: p })} />
        </>
      )}
    </section>
  );
}
