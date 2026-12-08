import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { hashPassword } from '../../src/modules/admin/admin-password';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from './app';
import { clearRateLimitKeys, resetDb, seedUser, tokenFor } from './fixtures';

const PASSWORD = 'a long test password';
const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 5.5 * 3_600_000;
const istDate = (date: Date) =>
  new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

describe('admin operations', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let token: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    await clearRateLimitKeys();
    await prisma.admin.create({
      data: {
        email: 'owner@budtale.test',
        password_hash: await hashPassword(PASSWORD),
      },
    });
    token = (
      await request(app.getHttpServer())
        .post('/api/v1/admin/auth/login')
        .send({ email: 'owner@budtale.test', password: PASSWORD })
    ).body.data.access_token as string;
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (path: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/admin/operations${path}`)
      .set('Authorization', `Bearer ${token}`);

  const aiCall = (feature: string, outcome: string, created_at: Date) => ({
    feature,
    model: 'gemini-test',
    input_tokens: 100,
    output_tokens: 20,
    thinking_tokens: 5,
    outcome: outcome as 'ok',
    duration_ms: 900,
    created_at,
  });

  it('shows AI use for 30 days with today per feature', async () => {
    const now = new Date();
    await prisma.aiCall.createMany({
      data: [
        aiCall('diagnose', 'ok', now),
        aiCall('diagnose', 'error', now),
        aiCall('plant_chat', 'ok', now),
        aiCall('identify', 'ok', new Date(now.getTime() - 40 * DAY_MS)),
      ],
    });

    const res = await get('/ai');
    expect(res.status).toBe(200);
    const body = res.body.data;
    expect(body.priced).toBe(false);
    expect(body.days).toHaveLength(30);
    expect(body.days[0].date).toBe(istDate(now));
    expect(body.days[0].features.diagnose).toMatchObject({
      calls: 2,
      failed: 1,
      input_tokens: 200,
      cost_usd: null,
    });
    expect(body.days[0].features.plant_chat.calls).toBe(1);
    expect(body.totals.days_30.calls).toBe(3);
  });

  it("shows today's reminders and empty days", async () => {
    const today = istDate(new Date());
    const [a, b] = [await seedUser(prisma), await seedUser(prisma)];
    await prisma.reminderSend.createMany({
      data: [
        { user_id: a.id, slot: 'MORNING', ist_date: today },
        { user_id: b.id, slot: 'MORNING', ist_date: today },
        { user_id: a.id, slot: 'EVENING', ist_date: today },
      ],
    });

    const res = await get('/reminders');
    expect(res.status).toBe(200);
    expect(res.body.data.days).toHaveLength(30);
    expect(res.body.data.days[0]).toEqual({
      date: today,
      morning: 2,
      evening: 1,
    });
    expect(res.body.data.days[1]).toMatchObject({ morning: 0, evening: 0 });
  });

  it('lists accounts waiting to be erased, soonest first', async () => {
    const later = await seedUser(prisma, {
      email: 'later@example.test',
      deletion_requested_at: new Date('2026-12-01T00:00:00Z'),
      deletion_due_at: new Date('2026-12-31T00:00:00Z'),
    });
    const sooner = await seedUser(prisma, {
      email: 'sooner@example.test',
      deletion_requested_at: new Date('2026-11-20T00:00:00Z'),
      deletion_due_at: new Date('2026-12-20T00:00:00Z'),
    });
    await seedUser(prisma, { email: 'staying@example.test' });

    const res = await get('/deletions');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        id: sooner.id,
        email: 'sooner@example.test',
        name: 'Test Gardener',
        requested_at: '2026-11-20T00:00:00.000Z',
        due_at: '2026-12-20T00:00:00.000Z',
      },
      expect.objectContaining({ id: later.id, email: 'later@example.test' }),
    ]);
  });

  it('is closed to app user tokens', async () => {
    const gardener = await seedUser(prisma);
    for (const path of ['/ai', '/reminders', '/deletions']) {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/admin/operations${path}`)
        .set('Authorization', `Bearer ${tokenFor(app, gardener)}`);
      expect(res.status).toBe(401);
    }
  });
});
