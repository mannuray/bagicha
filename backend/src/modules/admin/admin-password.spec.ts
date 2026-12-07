import { hashPassword, verifyPassword } from './admin-password';

describe('admin passwords', () => {
  it('verifies the password a hash was made from', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(await verifyPassword('correct horse battery', hash)).toBe(true);
  });

  it('refuses any other password', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(await verifyPassword('correct horse batter', hash)).toBe(false);
    expect(await verifyPassword('', hash)).toBe(false);
  });

  it('never stores the password itself, and salts every hash', async () => {
    const a = await hashPassword('same password here');
    const b = await hashPassword('same password here');
    expect(a).not.toContain('same password here');
    expect(a).toMatch(/^scrypt\$/);
    expect(a).not.toBe(b);
  });

  it('refuses a malformed or foreign hash instead of throwing', async () => {
    expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
    expect(await verifyPassword('x', 'bcrypt$2b$10$abc')).toBe(false);
    expect(await verifyPassword('x', 'scrypt$16384$8$1$zz$zz')).toBe(false);
  });
});
