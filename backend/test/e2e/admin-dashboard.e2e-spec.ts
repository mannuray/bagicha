import { INestApplication } from '@nestjs/common';
import { Admin, PrismaClient } from '@prisma/client';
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
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

describe('admin dashboard and audit log', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let admin: Admin;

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
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const adminToken = async () =>
    (
      await http()
        .post('/api/v1/admin/auth/login')
        .send({ email: 'owner@budtale.test', password: PASSWORD })
    ).body.data.access_token as string;
  const get = async (path: string, query: Record<string, string> = {}) =>
    http()
      .get(`/api/v1/admin${path}`)
      .query(query)
      .set('Authorization', `Bearer ${await adminToken()}`);

  describe('dashboard', () => {
    it('counts gardeners, plants, scans and plant chat', async () => {
      const veteran = await seedUser(prisma, {
        created_at: daysAgo(10),
        last_seen_at: daysAgo(2),
        plant_chat_access: true,
      });
      await seedUser(prisma, {
        deletion_requested_at: daysAgo(1),
        deletion_due_at: new Date(Date.now() + 29 * DAY),
      });
      await seedUser(prisma, { last_seen_at: daysAgo(8) });

      const mango = await seedPlant(prisma, veteran.id);
      await seedPlant(prisma, veteran.id);
      await seedPlant(prisma, veteran.id, {
        ended_at: daysAgo(1),
        end_reason: 'WEATHER',
      });
      for (const created_at of [daysAgo(3), daysAgo(9)]) {
        await prisma.diagnosisSession.create({
          data: {
            subject_type: 'TREE',
            subject_id: mango.id,
            plant_id: mango.id,
            created_at,
          },
        });
      }
      const chat = await prisma.plantChat.create({
        data: { user_id: veteran.id, plant_id: mango.id },
      });
      for (const role of ['USER', 'USER', 'ASSISTANT'] as const) {
        await prisma.plantChatTurn.create({
          data: { chat_id: chat.id, role, text: 'hi' },
        });
      }

      const res = await get('/dashboard');
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        gardeners: { total: 3, new_7d: 2, pending_deletion: 1, active_7d: 1 },
        plants_growing: 2,
        scans_7d: 1,
        plant_chat: { users_on: 1, messages_today: 2 },
      });
    });

    it('is closed to app user tokens', async () => {
      const gardener = await seedUser(prisma);
      const res = await http()
        .get('/api/v1/admin/dashboard')
        .set('Authorization', `Bearer ${tokenFor(app, gardener)}`);
      expect(res.status).toBe(401);
    });
  });

  describe('audit log', () => {
    it('lists admin actions only, newest first, naming the admin', async () => {
      const gardener = await seedUser(prisma);
      const token = await adminToken(); // ADMIN_SIGNED_IN
      await http()
        .put(`/api/v1/admin/users/${gardener.id}/plant-chat`)
        .set('Authorization', `Bearer ${token}`)
        .send({ enabled: true });
      await prisma.auditEvent.createMany({
        data: [
          {
            actor_user_id: gardener.id,
            action: 'COMMUNITY_REPORT_FILED',
            target_type: 'post',
            target_id: 'p1',
            snapshot: { content_excerpt: 'private words' },
          },
          {
            actor_user_id: gardener.id,
            action: 'AUTH_SIGNED_IN',
            target_type: 'user',
            target_id: gardener.id,
            snapshot: {},
          },
        ],
      });

      const res = await http()
        .get('/api/v1/admin/audit')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.data.map((e: { action: string }) => e.action)).toEqual([
        'PLANT_CHAT_ACCESS_CHANGED',
        'ADMIN_SIGNED_IN',
      ]);
      expect(res.body.data[0]).toEqual({
        id: expect.any(String),
        at: expect.any(String),
        action: 'PLANT_CHAT_ACCESS_CHANGED',
        admin_email: 'owner@budtale.test',
        target_type: 'user',
        target_id: gardener.id,
        snapshot: { admin_id: admin.id, enabled: true },
      });
      expect(res.body.data[1]).toMatchObject({
        action: 'ADMIN_SIGNED_IN',
        admin_email: 'owner@budtale.test',
      });
      expect(res.body.pagination).toMatchObject({ page_size: 50 });
      expect(JSON.stringify(res.body)).not.toContain('private words');
    });

    it('filters by one admin action', async () => {
      const gardener = await seedUser(prisma);
      const token = await adminToken();
      await http()
        .put(`/api/v1/admin/users/${gardener.id}/plant-chat`)
        .set('Authorization', `Bearer ${token}`)
        .send({ enabled: true });
      const res = await http()
        .get('/api/v1/admin/audit')
        .query({ action: 'PLANT_CHAT_ACCESS_CHANGED' })
        .set('Authorization', `Bearer ${token}`);
      expect(res.body.data.map((e: { action: string }) => e.action)).toEqual([
        'PLANT_CHAT_ACCESS_CHANGED',
      ]);
    });

    it('refuses to filter by an action that is not an admin action', async () => {
      const res = await get('/audit', { action: 'COMMUNITY_REPORT_FILED' });
      expect(res.status).toBe(422);
    });

    it('shows no admin email once that admin is removed', async () => {
      await adminToken();
      const other = await prisma.admin.create({
        data: { email: 'second@budtale.test', password_hash: 'x' },
      });
      await prisma.auditEvent.create({
        data: {
          actor_user_id: null,
          action: 'ADMIN_SIGNED_IN',
          target_type: 'admin',
          target_id: other.id,
          snapshot: {},
        },
      });
      await prisma.admin.delete({ where: { id: other.id } });
      const res = await get('/audit');
      const removed = res.body.data.find(
        (e: { target_id: string }) => e.target_id === other.id,
      );
      expect(removed.admin_email).toBeNull();
    });

    it('is closed to app user tokens', async () => {
      const gardener = await seedUser(prisma);
      const res = await http()
        .get('/api/v1/admin/audit')
        .set('Authorization', `Bearer ${tokenFor(app, gardener)}`);
      expect(res.status).toBe(401);
    });
  });
});
