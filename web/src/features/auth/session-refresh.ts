import type { User } from './schemas';
import type { SessionStore } from './session';

export interface SessionRefresher {
  /** Reloads the signed-in user; quietly keeps the saved one if the server can't be reached. */
  refresh(options?: { force?: boolean }): Promise<void>;
}

/**
 * Keeps the saved user in step with the server, so a change made elsewhere
 * (an admin turning plant chat on, for one) shows without signing in again.
 */
export function createSessionRefresher({
  session,
  loadUser,
  now = Date.now,
  minGapMs = 60_000,
}: {
  session: SessionStore;
  loadUser: () => Promise<User>;
  now?: () => number;
  minGapMs?: number;
}): SessionRefresher {
  let lastAt = -Infinity;
  let inFlight: Promise<void> | null = null;

  async function run(): Promise<void> {
    const token = session.tokens.get();
    const before = session.get().user;
    let user: User;
    try {
      user = await loadUser();
    } catch {
      return; // offline or asleep: the saved user stands; a 401 already signed them out
    }
    // Only for the same sign-in: an answer that lands after sign-out or a switch is stale.
    const current = session.get().user;
    if (session.tokens.get() === token && current && before && current.id === before.id && user.id === current.id) {
      session.updateUser(user);
    }
  }

  return {
    refresh({ force = false } = {}) {
      if (!session.get().user) return Promise.resolve();
      if (inFlight) return inFlight;
      if (!force && now() - lastAt < minGapMs) return Promise.resolve();
      lastAt = now();
      inFlight = run().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
  };
}
