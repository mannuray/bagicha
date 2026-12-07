/** TanStack Query keys, in one place so changes can invalidate what they touch. */
export const queryKeys = {
  dashboard: ['admin', 'dashboard'] as const,
  users: ['admin', 'users'] as const,
  usersPage: (q: string, page: number) => ['admin', 'users', q, page] as const,
  user: (id: string) => ['admin', 'user', id] as const,
  audit: (action: string, page: number) => ['admin', 'audit', action, page] as const,
};
