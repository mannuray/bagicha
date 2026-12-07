import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { ApiProvider, createApiClient } from '../lib/api-client';
import { AdminSessionProvider, createAdminSession, memoryStorage, type AdminSession } from '../lib/session';
import { AppRoutes } from '../app/routes';
import { API } from './msw';

export const testAdmin = { id: 'a1', email: 'owner@budtale.test' };

export function signedInSession(): AdminSession {
  const session = createAdminSession(memoryStorage());
  session.signIn('tok', testAdmin);
  return session;
}

/** Renders the whole console at `route`, against the MSW test API. */
export function renderApp(route: string, session: AdminSession = signedInSession(), extra?: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const api = createApiClient({ baseUrl: API, session });
  return {
    session,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ApiProvider value={api}>
          <AdminSessionProvider value={session}>
            <MemoryRouter initialEntries={[route]}>
              <AppRoutes />
              {extra}
            </MemoryRouter>
          </AdminSessionProvider>
        </ApiProvider>
      </QueryClientProvider>,
    ),
  };
}
