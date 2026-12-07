import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { BrowserRouter } from 'react-router';
import { ApiProvider, createApiClient } from '../lib/api-client';
import { AdminSessionProvider, createAdminSession } from '../lib/session';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';

/** Builds the console's long-lived services once. */
export function AppProviders({ children }: { children: ReactNode }) {
  const [services] = useState(() => {
    const session = createAdminSession(window.sessionStorage);
    return {
      session,
      api: createApiClient({ baseUrl: API_URL, session }),
      queryClient: new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }),
    };
  });
  return (
    <QueryClientProvider client={services.queryClient}>
      <ApiProvider value={services.api}>
        <AdminSessionProvider value={services.session}>
          <BrowserRouter>{children}</BrowserRouter>
        </AdminSessionProvider>
      </ApiProvider>
    </QueryClientProvider>
  );
}
