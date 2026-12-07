import { QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { createApiClient } from '../lib/api-client';
import { ApiProvider } from '../lib/api';
import { createQueryClient } from '../lib/query-client';
import type { TokenStore } from '../lib/token-store';
import { createSessionStore, SessionProvider, type SessionStore, type User } from '../features/auth';
import { API } from './msw/server';
import { testFetch } from './node-fetch';
import { ClockProvider, systemClock } from '../lib/clock';
import { createSessionOnce, SessionOnceProvider, type SessionOnce } from '../lib/session-once';
import { memoryKeyValueStore, StorageProvider, type KeyValueStore } from '../lib/storage';
import { ReporterProvider, type Reporter } from '../lib/reporter';
import { APP_TABS } from '../app/nav-tabs';
import { NavTabsProvider } from '../ui';

export function memoryTokenStore(initial: string | null = 'test-token'): TokenStore {
  let value = initial;
  return {
    get: () => value,
    set: (t) => {
      value = t;
    },
    clear: () => {
      value = null;
    },
  };
}

export const testUser = (over: Partial<User> = {}): User => ({
  id: 'u1',
  email: 'asha@example.com',
  name: 'Asha',
  district: 'Patna',
  region_cluster: 'EAST_INDIA',
  garden_types: ['trees'],
  language_pref: 'en',
  subscription_tier: 'FREE',
  premium_expires_at: null,
  badge_level: 'Seedling',
  avatar_key: null,
  deletion_due_at: null,
  reminder_morning_min: 420,
  reminder_evening_min: 1080,
  features: { plant_chat: false },
  ...over,
});

export interface TestAppOptions {
  route?: string | { pathname: string; state?: unknown };
  user?: User | null;
  /** A fixed clock for the screen ("now"); the real clock when omitted. */
  now?: Date;
  /** Storage for drafts etc.; a fresh in-memory one when omitted. */
  storage?: KeyValueStore;
  /** Where failures are reported; silent when omitted. */
  report?: Reporter;
}

export function createTestSession(user: User | null = testUser()): SessionStore {
  const store = createSessionStore(memoryTokenStore(user ? 'test-token' : null), memoryKeyValueStore());
  if (user) store.signIn('test-token', user);
  return store;
}

/** Providers every screen needs, wired to the MSW test API and an in-memory session. */
export function TestProviders({
  children,
  route = '/',
  session,
  now,
  once,
  storage,
  report,
}: { children: ReactNode; route?: TestAppOptions['route']; session: SessionStore; now?: Date; once?: SessionOnce; storage?: KeyValueStore; report?: Reporter }) {
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const api = createApiClient({
    baseUrl: API,
    tokens: session.tokens,
    onUnauthorized: () => session.expire(),
    fetchImpl: testFetch,
  });
  return (
    <QueryClientProvider client={queryClient}>
      <ApiProvider client={api}>
        <SessionProvider store={session}>
          <ClockProvider value={now ? { now: () => new Date(now) } : systemClock}>
            <SessionOnceProvider value={once ?? createSessionOnce()}>
              <NavTabsProvider value={APP_TABS}>
                <ReporterProvider value={report ?? (() => undefined)}>
                <StorageProvider value={storage ?? memoryKeyValueStore()}>
                  <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
                </StorageProvider>
                </ReporterProvider>
              </NavTabsProvider>
            </SessionOnceProvider>
          </ClockProvider>
        </SessionProvider>
      </ApiProvider>
    </QueryClientProvider>
  );
}

export function renderWithApp(
  ui: ReactElement,
  options: TestAppOptions & Omit<RenderOptions, 'wrapper'> = {},
) {
  const { route, user = testUser(), now, storage, report, ...rest } = options;
  const session = createTestSession(user);
  const once = createSessionOnce();
  const result = render(ui, {
    wrapper: ({ children }) => (
      <TestProviders route={route} session={session} now={now} once={once} storage={storage} report={report}>
        {children}
      </TestProviders>
    ),
    ...rest,
  });
  return { ...result, session, once };
}
