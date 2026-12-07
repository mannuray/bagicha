import { describe, expect, it, vi } from 'vitest';
import { createTestSession, testUser } from '../../test/render';
import { createSessionRefresher } from './session-refresh';

const fresh = testUser({ features: { plant_chat: true } });

function setup(loadUser = vi.fn().mockResolvedValue(fresh)) {
  const session = createTestSession(testUser());
  let clock = 0;
  const refresher = createSessionRefresher({ session, loadUser, now: () => clock, minGapMs: 60_000 });
  return { session, loadUser, refresher, advance: (ms: number) => (clock += ms) };
}

describe('session refresh', () => {
  it('replaces the saved user with what the server says now', async () => {
    const { session, refresher } = setup();
    await refresher.refresh();
    expect(session.get().user?.features.plant_chat).toBe(true);
  });

  it('asks at most once a minute, unless forced', async () => {
    const { loadUser, refresher, advance } = setup();
    await refresher.refresh();
    await refresher.refresh();
    expect(loadUser).toHaveBeenCalledTimes(1);
    await refresher.refresh({ force: true });
    expect(loadUser).toHaveBeenCalledTimes(2);
    advance(60_000);
    await refresher.refresh();
    expect(loadUser).toHaveBeenCalledTimes(3);
  });

  it('does nothing when nobody is signed in', async () => {
    const { session, loadUser, refresher } = setup();
    session.signOut();
    await refresher.refresh({ force: true });
    expect(loadUser).not.toHaveBeenCalled();
  });

  it('keeps the saved user when the server cannot be reached', async () => {
    const { session, refresher } = setup(vi.fn().mockRejectedValue(new Error('offline')));
    const before = session.get().user;
    await expect(refresher.refresh()).resolves.toBeUndefined();
    expect(session.get().user).toBe(before);
  });

  it('drops an answer that arrives after the person signed out', async () => {
    let answer!: (u: typeof fresh) => void;
    const { session, refresher } = setup(vi.fn(() => new Promise<typeof fresh>((r) => (answer = r))));
    const pending = refresher.refresh();
    session.signOut();
    answer(fresh);
    await pending;
    expect(session.get().user).toBeNull();
  });

  it('drops an answer for a different account than the one now signed in', async () => {
    let answer!: (u: typeof fresh) => void;
    const { session, refresher } = setup(vi.fn(() => new Promise<typeof fresh>((r) => (answer = r))));
    const pending = refresher.refresh();
    session.signIn('other-token', testUser({ id: 'someone-else' }));
    answer(fresh);
    await pending;
    expect(session.get().user?.id).toBe('someone-else');
  });
});
