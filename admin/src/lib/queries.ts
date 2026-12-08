/** TanStack Query keys, in one place so changes can invalidate what they touch. */
export const queryKeys = {
  dashboard: ['admin', 'dashboard'] as const,
  users: ['admin', 'users'] as const,
  usersPage: (q: string, page: number) => ['admin', 'users', q, page] as const,
  user: (id: string) => ['admin', 'user', id] as const,
  audit: (action: string, page: number) => ['admin', 'audit', action, page] as const,
  catalogue: ['admin', 'catalogue'] as const,
  referenceRegions: ['admin', 'reference', 'regions'] as const,
  referenceRegion: (key: string) => ['admin', 'reference', 'regions', key] as const,
  referenceMethods: ['admin', 'reference', 'methods'] as const,
  referenceCareSteps: ['admin', 'reference', 'care-steps'] as const,
  catalogueList: (kind: string, q: string, status: string, page: number) =>
    ['admin', 'catalogue', kind, q, status, page] as const,
  catalogueEntry: (kind: string, key: string) => ['admin', 'catalogue', kind, 'entry', key] as const,
  operationsAi: ['admin', 'operations', 'ai'] as const,
  operationsReminders: ['admin', 'operations', 'reminders'] as const,
  operationsDeletions: ['admin', 'operations', 'deletions'] as const,
  plantsOverview: (district: string) => ['admin', 'plants', district] as const,
};
