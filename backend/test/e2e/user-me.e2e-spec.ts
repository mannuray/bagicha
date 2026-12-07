import { INestApplication } from '@nestjs/common';
import { PrismaClient, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from './app';
import { resetDb, seedUser, tokenFor } from './fixtures';

describe('GET /user/me', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let user: User;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    user = await seedUser(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  const me = (token = tokenFor(app, user)) =>
    request(app.getHttpServer())
      .get('/api/v1/user/me')
      .set('Authorization', `Bearer ${token}`);

  it('returns the signed-in user as the app sees them', async () => {
    const res = await me();
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id: user.id,
      email: user.email,
      features: { plant_chat: false },
    });
    expect(res.body.data).not.toHaveProperty('latitude');
  });

  it('shows plant chat as soon as it is turned on, with the same token', async () => {
    await prisma.user.update({
      where: { id: user.id },
      data: { plant_chat_access: true },
    });
    expect((await me()).body.data.features).toEqual({ plant_chat: true });
  });

  it('still answers for an account waiting to be deleted, so the app can offer to keep it', async () => {
    const due = new Date(Date.now() + 86_400_000);
    await prisma.user.update({
      where: { id: user.id },
      data: { deletion_requested_at: new Date(), deletion_due_at: due },
    });
    const res = await me();
    expect(res.status).toBe(200);
    expect(res.body.data.deletion_due_at).toBe(due.toISOString());
  });

  it('records when the gardener was last seen', async () => {
    await me();
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.last_seen_at).toBeInstanceOf(Date);
  });

  it('updates last seen at most once an hour', async () => {
    const recent = new Date(Date.now() - 30 * 60_000);
    await prisma.user.update({
      where: { id: user.id },
      data: { last_seen_at: recent },
    });
    await me();
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
        .last_seen_at,
    ).toEqual(recent);
    const old = new Date(Date.now() - 2 * 3_600_000);
    await prisma.user.update({
      where: { id: user.id },
      data: { last_seen_at: old },
    });
    await me();
    const after = (
      await prisma.user.findUniqueOrThrow({ where: { id: user.id } })
    ).last_seen_at as Date;
    expect(after.getTime()).toBeGreaterThan(old.getTime());
  });

  it('does not show last seen to the gardener', async () => {
    expect((await me()).body.data).not.toHaveProperty('last_seen_at');
  });

  it('refuses without a valid token', async () => {
    expect((await me('junk')).status).toBe(401);
  });
});
