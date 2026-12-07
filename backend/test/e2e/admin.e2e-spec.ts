import { INestApplication } from '@nestjs/common';
import { Admin, PrismaClient, User } from '@prisma/client';
import request from 'supertest';
import { hashPassword } from '../../src/modules/admin/admin-password';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from './app';
import { clearRateLimitKeys, resetDb, seedUser, tokenFor } from './fixtures';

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
        .query({ email: 'mali@example.test' })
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
      const res = await http()
        .get('/api/v1/admin/users')
        .query({ email: 'mali@example.test' });
      expect(res.status).toBe(401);
    });

    it('stops accepting the token once the admin is removed', async () => {
      const token = await adminToken();
      await prisma.admin.delete({ where: { id: admin.id } });
      const res = await http()
        .get('/api/v1/admin/users')
        .query({ email: 'mali@example.test' })
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    });
  });

  describe('finding a gardener', () => {
    it('finds accounts by email, any letter case, with their plant chat state', async () => {
      const res = await http()
        .get('/api/v1/admin/users')
        .query({ email: 'mali@example.test' })
        .set('Authorization', `Bearer ${await adminToken()}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        items: [
          {
            id: gardener.id,
            email: 'Mali@Example.test',
            name: 'Test Gardener',
            plant_chat: false,
            created_at: gardener.created_at.toISOString(),
          },
        ],
      });
    });

    it('returns no items for an email nobody has', async () => {
      const res = await http()
        .get('/api/v1/admin/users')
        .query({ email: 'nobody@example.test' })
        .set('Authorization', `Bearer ${await adminToken()}`);
      expect(res.body.data).toEqual({ items: [] });
    });

    it('requires an email to search by', async () => {
      const res = await http()
        .get('/api/v1/admin/users')
        .set('Authorization', `Bearer ${await adminToken()}`);
      expect(res.status).toBe(422);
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
