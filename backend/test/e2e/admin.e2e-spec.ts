import { INestApplication } from '@nestjs/common';
import { Admin, PrismaClient, User } from '@prisma/client';
import request from 'supertest';
import { hashPassword } from '../../src/modules/admin/admin-password';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from './app';
import {
  clearRateLimitKeys,
  resetDb,
  seedPlant,
  seedUser,
  tokenFor,
} from './fixtures';

const PASSWORD = 'a long test password';

describe('admin API', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let admin: Admin;
  let gardener: User;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    await clearRateLimitKeys();
    admin = await prisma.admin.create({
      data: {
        email: 'owner@budtale.test',
        password_hash: await hashPassword(PASSWORD),
      },
    });
    gardener = await seedUser(prisma, { email: 'Mali@Example.test' });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const login = (email: string, password: string) =>
    http().post('/api/v1/admin/auth/login').send({ email, password });
  const adminToken = async () =>
    (await login('owner@budtale.test', PASSWORD)).body.data
      .access_token as string;

  describe('sign-in', () => {
    it('returns an admin token for the right email and password, any letter case', async () => {
      const res = await login('Owner@Budtale.test', PASSWORD);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        access_token: expect.any(String),
        admin: { id: admin.id, email: 'owner@budtale.test' },
      });
      const row = await prisma.admin.findUniqueOrThrow({
        where: { id: admin.id },
      });
      expect(row.last_login_at).not.toBeNull();
    });

    it('gives the same answer for a wrong password and an unknown email', async () => {
      const wrong = await login('owner@budtale.test', 'not the password');
      const unknown = await login('nobody@budtale.test', PASSWORD);
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      const { code, message } = unknown.body.error;
      expect(wrong.body.error).toMatchObject({ code, message });
      expect(wrong.body.error.code).toBe('ADMIN_LOGIN_FAILED');
    });

    it('never returns the password hash', async () => {
      const res = await login('owner@budtale.test', PASSWORD);
      expect(JSON.stringify(res.body)).not.toContain('scrypt');
    });

    it('slows down repeated guessing from one address', async () => {
      let last = 0;
      for (let i = 0; i < 11; i += 1) {
        last = (await login('owner@budtale.test', `guess ${i}`)).status;
      }
      expect(last).toBe(429);
    });

    it('rejects a body that is not an email and password', async () => {
      const res = await http()
        .post('/api/v1/admin/auth/login')
        .send({ email: 'not-an-email', password: '' });
      expect(res.status).toBe(422);
    });
  });

  describe('tokens stay apart', () => {
    it('refuses an app user token on the admin API', async () => {
      const res = await http()
        .get('/api/v1/admin/users')
        .query({ q: 'mali' })
        .set('Authorization', `Bearer ${tokenFor(app, gardener)}`);
      expect(res.status).toBe(401);
    });

    it('refuses an admin token on the app API', async () => {
      const res = await http()
        .patch('/api/v1/user/profile')
        .set('Authorization', `Bearer ${await adminToken()}`)
        .send({ district: 'Patna' });
      expect(res.status).toBe(401);
    });

    it('refuses the admin API with no token', async () => {
      const res = await http().get('/api/v1/admin/users').query({ q: 'mali' });
      expect(res.status).toBe(401);
    });

    it('stops accepting the token once the admin is removed', async () => {
      const token = await adminToken();
      await prisma.admin.delete({ where: { id: admin.id } });
      const res = await http()
        .get('/api/v1/admin/users')
        .query({ q: 'mali' })
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    });
  });

  describe('finding gardeners', () => {
    const ROW_KEYS = [
      'created_at',
      'district',
      'email',
      'id',
      'last_seen_at',
      'name',
      'plant_chat',
    ];
    const list = async (query: Record<string, string | number> = {}) =>
      http()
        .get('/api/v1/admin/users')
        .query(query)
        .set('Authorization', `Bearer ${await adminToken()}`);

    it('lists everyone newest first, 20 a page, as rows with only the listed fields', async () => {
      const older = await seedUser(prisma, {
        created_at: new Date('2026-01-01T00:00:00Z'),
      });
      const res = await list();
      expect(res.status).toBe(200);
      expect(res.body.data.map((u: { id: string }) => u.id)).toEqual([
        gardener.id,
        older.id,
      ]);
      expect(res.body.pagination).toMatchObject({
        page: 1,
        page_size: 20,
        total_items: 2,
      });
      expect(Object.keys(res.body.data[0]).sort()).toEqual(ROW_KEYS);
      expect(res.body.data[0]).toMatchObject({
        id: gardener.id,
        email: 'Mali@Example.test',
        name: 'Test Gardener',
        district: 'Patna',
        plant_chat: false,
        last_seen_at: null,
      });
    });

    it('matches part of the email or the name, any letter case', async () => {
      const byName = await seedUser(prisma, {
        name: 'Mali Ram',
        email: 'ram@example.test',
      });
      await seedUser(prisma, { name: 'Sita', email: 'sita@example.test' });
      const res = await list({ q: 'mali' });
      expect(res.body.data.map((u: { id: string }) => u.id).sort()).toEqual(
        [gardener.id, byName.id].sort(),
      );
    });

    it('treats % and _ in the search as plain characters', async () => {
      const shade = await seedUser(prisma, { name: '50% Shade' });
      await seedUser(prisma, { name: '500 Roses' });
      const res = await list({ q: '50%' });
      expect(res.body.data.map((u: { id: string }) => u.id)).toEqual([
        shade.id,
      ]);
    });

    it('answers an empty page past the end, with the right totals', async () => {
      const res = await list({ page: 99 });
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.pagination).toMatchObject({
        total_items: 1,
        has_next: false,
      });
    });

    it('lists an old account with no email and no name', async () => {
      const old = await seedUser(prisma, { email: null, name: null });
      const res = await list();
      expect(res.body.data).toContainEqual(
        expect.objectContaining({ id: old.id, email: null, name: null }),
      );
    });
  });

  describe('one gardener', () => {
    const DETAIL_KEYS = [
      'created_at',
      'deletion_due_at',
      'district',
      'email',
      'id',
      'last_seen_at',
      'name',
      'plant_chat',
      'plants_ended',
      'plants_growing',
      'premium_expires_at',
      'region_cluster',
      'subscription_tier',
    ];
    const open = async (id: string) =>
      http()
        .get(`/api/v1/admin/users/${id}`)
        .set('Authorization', `Bearer ${await adminToken()}`);

    it('shows the account with its plant counts and nothing private', async () => {
      await seedPlant(prisma, gardener.id);
      await seedPlant(prisma, gardener.id);
      await seedPlant(prisma, gardener.id, {
        ended_at: new Date(),
        end_reason: 'WEATHER',
      });
      const res = await open(gardener.id);
      expect(res.status).toBe(200);
      expect(Object.keys(res.body.data).sort()).toEqual(DETAIL_KEYS);
      expect(res.body.data).toMatchObject({
        id: gardener.id,
        plants_growing: 2,
        plants_ended: 1,
        subscription_tier: 'FREE',
        deletion_due_at: null,
      });
    });

    it('answers 400 for an id that is not a UUID and 404 for an unknown one', async () => {
      expect((await open('not-a-uuid')).status).toBe(400);
      const res = await open('00000000-0000-4000-8000-000000000000');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('USER_NOT_FOUND');
    });

    it('is closed to app user tokens', async () => {
      const res = await http()
        .get(`/api/v1/admin/users/${gardener.id}`)
        .set('Authorization', `Bearer ${tokenFor(app, gardener)}`);
      expect(res.status).toBe(401);
    });
  });

  describe('signing a gardener out everywhere', () => {
    const signOut = async (id: string) =>
      http()
        .post(`/api/v1/admin/users/${id}/sign-out`)
        .set('Authorization', `Bearer ${await adminToken()}`);

    it('ends every sign-in of the account and records it', async () => {
      const token = tokenFor(app, gardener);
      const res = await signOut(gardener.id);
      expect(res.status).toBe(204);
      const after = await http()
        .patch('/api/v1/user/profile')
        .set('Authorization', `Bearer ${token}`)
        .send({ district: 'Patna' });
      expect(after.status).toBe(401);
      const events = await prisma.auditEvent.findMany({
        where: { action: 'ADMIN_SIGNED_OUT_USER' },
      });
      expect(events).toEqual([
        expect.objectContaining({
          actor_user_id: null,
          target_type: 'user',
          target_id: gardener.id,
          snapshot: { admin_id: admin.id },
        }),
      ]);
    });

    it('answers 400 for a bad id and 404 for an unknown one', async () => {
      expect((await signOut('not-a-uuid')).status).toBe(400);
      const res = await signOut('00000000-0000-4000-8000-000000000000');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('USER_NOT_FOUND');
    });

    it('is closed to app user tokens', async () => {
      const res = await http()
        .post(`/api/v1/admin/users/${gardener.id}/sign-out`)
        .set('Authorization', `Bearer ${tokenFor(app, gardener)}`);
      expect(res.status).toBe(401);
    });
  });

  describe('turning plant chat on and off', () => {
    const set = async (userId: string, body: object) =>
      http()
        .put(`/api/v1/admin/users/${userId}/plant-chat`)
        .set('Authorization', `Bearer ${await adminToken()}`)
        .send(body);

    it('turns plant chat on, and the gardener sees it straight away', async () => {
      const res = await set(gardener.id, { enabled: true });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        id: gardener.id,
        plant_chat: true,
        plants_growing: 0,
      });

      const profile = await http()
        .patch('/api/v1/user/profile')
        .set('Authorization', `Bearer ${tokenFor(app, gardener)}`)
        .send({ district: 'Patna' });
      expect(profile.body.data.features).toEqual({ plant_chat: true });
    });

    it('turns it off again', async () => {
      await set(gardener.id, { enabled: true });
      const res = await set(gardener.id, { enabled: false });
      expect(res.body.data.plant_chat).toBe(false);
    });

    it('writes who changed it, for whom and to what in the audit log', async () => {
      await set(gardener.id, { enabled: true });
      const events = await prisma.auditEvent.findMany({
        where: { action: 'PLANT_CHAT_ACCESS_CHANGED' },
      });
      expect(events).toEqual([
        expect.objectContaining({
          actor_user_id: null,
          target_type: 'user',
          target_id: gardener.id,
          snapshot: { admin_id: admin.id, enabled: true },
        }),
      ]);
    });

    it('answers not found for an unknown account', async () => {
      const res = await set('00000000-0000-4000-8000-000000000000', {
        enabled: true,
      });
      expect(res.status).toBe(404);
    });

    it('rejects anything but true or false', async () => {
      const res = await set(gardener.id, { enabled: 'yes' });
      expect(res.status).toBe(422);
    });

    it('is closed to app user tokens', async () => {
      const res = await http()
        .put(`/api/v1/admin/users/${gardener.id}/plant-chat`)
        .set('Authorization', `Bearer ${tokenFor(app, gardener)}`)
        .send({ enabled: true });
      expect(res.status).toBe(401);
      const row = await prisma.user.findUniqueOrThrow({
        where: { id: gardener.id },
      });
      expect(row.plant_chat_access).toBe(false);
    });
  });
});
