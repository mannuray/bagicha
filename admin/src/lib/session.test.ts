import { describe, expect, it } from 'vitest';
import { createAdminSession, memoryStorage } from './session';

const admin = { id: 'a1', email: 'owner@budtale.test' };

describe('admin session', () => {
  it('starts signed out', () => {
    expect(createAdminSession(memoryStorage()).get()).toEqual({ token: null, admin: null, expired: false });
  });

  it('keeps a sign-in across a new store over the same storage (a page reload)', () => {
    const storage = memoryStorage();
    createAdminSession(storage).signIn('tok', admin);
    expect(createAdminSession(storage).get()).toEqual({ token: 'tok', admin, expired: false });
  });

  it('expire() clears the sign-in and remembers why', () => {
    const storage = memoryStorage();
    const session = createAdminSession(storage);
    session.signIn('tok', admin);
    session.expire();
    expect(session.get()).toEqual({ token: null, admin: null, expired: true });
    expect(createAdminSession(storage).get().token).toBeNull();
  });

  it('signOut() clears without the expired note', () => {
    const session = createAdminSession(memoryStorage());
    session.signIn('tok', admin);
    session.signOut();
    expect(session.get()).toEqual({ token: null, admin: null, expired: false });
  });

  it('tells subscribers about changes', () => {
    const session = createAdminSession(memoryStorage());
    let calls = 0;
    session.subscribe(() => calls++);
    session.signIn('tok', admin);
    session.signOut();
    expect(calls).toBe(2);
  });

  it('ignores a stored value it cannot read', () => {
    const storage = memoryStorage();
    storage.setItem('budtale.admin.token', '{not json');
    expect(createAdminSession(storage).get().token).toBeNull();
  });
});
