import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter } from 'react-router';
import { z } from 'zod';
import { createSessionRefresher, createSessionStore, SessionProvider, userSchema } from '../features/auth';
import { createApiClient } from '../lib/api-client';
import { ApiProvider } from '../lib/api';
import { createQueryClient } from '../lib/query-client';
import { clearOnUserChange, createSessionOnce, SessionOnceProvider } from '../lib/session-once';
import { localKeyValueStore, StorageProvider } from '../lib/storage';
import { localTokenStore } from '../lib/token-store';
import { onForeground } from './foreground';
import { ServerWakeBanner } from './server-wake';
import { createServerWake } from './server-wake-store';
import { APP_TABS } from './nav-tabs';
import { NavTabsProvider } from '../ui';
import { reportError } from '../lib/report-error';
import i18n from '../lib/i18n';
import { followLanguage } from '../lib/language';
import { ReporterProvider } from '../lib/reporter';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';

/** Builds the app's long-lived services once and wires the 401 → sign-out path. */
export function AppProviders({ children }: { children: ReactNode }) {
  const [services] = useState(() => {
    const session = createSessionStore(localTokenStore, localKeyValueStore);
    const queryClient = createQueryClient();
    const wake = createServerWake();
    const once = createSessionOnce();
    clearOnUserChange(session, once);
    const api = createApiClient({
      baseUrl: API_URL,
      tokens: localTokenStore,
      onUnauthorized: () => session.expire(),
      onSlow: wake.set,
      report: reportError,
      language: () => i18n.language,
      // Refused plant chat: access was taken away, so the saved user is out of date.
      onApiError: (err) => {
        if (err.code === 'PLANT_CHAT_NOT_ALLOWED') void refresher.refresh({ force: true });
      },
    });
    const refresher = createSessionRefresher({ session, loadUser: () => api.get('/user/me', userSchema) });
    return { session, queryClient, api, wake, once, refresher };
  });

  // Pick up changes made elsewhere (an admin turning plant chat on) on open and on return.
  useEffect(() => {
    void services.refresher.refresh({ force: true });
    return onForeground(() => void services.refresher.refresh());
  }, [services]);

  // Wake the server (asleep on the free Render plan) while the splash and login show.
  useEffect(() => {
    services.api.get('/health/live', z.unknown()).catch(() => undefined);
  }, [services]);

  // Show the app in the user's language (the device's before sign-in).
  useEffect(() => followLanguage(services.session, i18n, services.queryClient, localKeyValueStore), [services]);

  // Never show one user's cached data to the next.
  useEffect(
    () =>
      services.session.subscribe(() => {
        if (!services.session.get().user) services.queryClient.clear();
      }),
    [services],
  );

  return (
    <QueryClientProvider client={services.queryClient}>
      <ApiProvider client={services.api}>
        <SessionProvider store={services.session}>
          <ServerWakeBanner wake={services.wake} />
          <SessionOnceProvider value={services.once}>
            <NavTabsProvider value={APP_TABS}>
              <ReporterProvider value={reportError}>
              <StorageProvider value={localKeyValueStore}>
                <BrowserRouter>{children}</BrowserRouter>
              </StorageProvider>
              </ReporterProvider>
            </NavTabsProvider>
          </SessionOnceProvider>
        </SessionProvider>
      </ApiProvider>
    </QueryClientProvider>
  );
}
