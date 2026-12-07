import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useAdminSession } from '../lib/session';

/** Only a signed-in admin gets past; everyone else goes to sign-in. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { token } = useAdminSession();
  return token ? children : <Navigate to="/login" replace />;
}
