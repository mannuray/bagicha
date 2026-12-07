import { createContext, useContext, useSyncExternalStore } from 'react';

const KEY = 'budtale.admin.token';

export interface SignedInAdmin {
  id: string;
  email: string;
}

export interface AdminSessionState {
  token: string | null;
  admin: SignedInAdmin | null;
  /** Set when the server ended the session (401), so sign-in can say why. */
  expired: boolean;
}

export interface AdminSession {
  get(): AdminSessionState;
  subscribe(listener: () => void): () => void;
  signIn(token: string, admin: SignedInAdmin): void;
  signOut(): void;
  expire(): void;
}

/** The slice of Web Storage the session needs (sessionStorage in the browser). */
export type SessionStorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function memoryStorage(): SessionStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

function load(storage: SessionStorageLike): AdminSessionState {
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? 'null') as { token?: unknown; admin?: SignedInAdmin } | null;
    if (saved && typeof saved.token === 'string' && saved.admin) {
      return { token: saved.token, admin: saved.admin, expired: false };
    }
  } catch {
    // unreadable: treated as signed out
  }
  return { token: null, admin: null, expired: false };
}

/**
 * The signed-in admin. Kept in sessionStorage: closing the tab signs out,
 * and the token itself lasts 8 hours.
 */
export function createAdminSession(storage: SessionStorageLike): AdminSession {
  let state = load(storage);
  const listeners = new Set<() => void>();
  const set = (next: AdminSessionState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    signIn(token, admin) {
      storage.setItem(KEY, JSON.stringify({ token, admin }));
      set({ token, admin, expired: false });
    },
    signOut() {
      storage.removeItem(KEY);
      set({ token: null, admin: null, expired: false });
    },
    expire() {
      storage.removeItem(KEY);
      set({ token: null, admin: null, expired: true });
    },
  };
}

const SessionContext = createContext<AdminSession | null>(null);
export const AdminSessionProvider = SessionContext.Provider;

export function useAdminSession(): AdminSessionState & { session: AdminSession } {
  const session = useContext(SessionContext);
  if (!session) throw new TypeError('useAdminSession must be used inside <AdminSessionProvider>');
  const state = useSyncExternalStore(session.subscribe, session.get, session.get);
  return { ...state, session };
}
