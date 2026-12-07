import { INestApplication } from '@nestjs/common';
import { PrismaClient, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from './app';
import { resetDb, seedUser, tokenFor } from './fixtures';

describe('profile region', () => {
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

  const update = (body: object) =>
    request(app.getHttpServer())
      .patch('/api/v1/user/profile')
      .set('Authorization', `Bearer ${tokenFor(app, user)}`)
      .send(body);

  describe('features', () => {
    afterEach(() => {
      delete process.env.PLANT_CHAT_ALLOWED_USERS;
    });

    it('turns plant chat on for a user on the allow-list', async () => {
      process.env.PLANT_CHAT_ALLOWED_USERS = `someone-else, ${user.id}`;
      const res = await update({ district: 'Nagpur' });
      expect(res.body.data.features).toEqual({ plant_chat: true });
    });

    it('keeps plant chat off for everyone else', async () => {
      process.env.PLANT_CHAT_ALLOWED_USERS = 'someone-else';
      const res = await update({ district: 'Nagpur' });
      expect(res.body.data.features).toEqual({ plant_chat: false });
    });
  });

  it('stores the chosen region and district', async () => {
    const res = await update({
      region_cluster: 'SOUTH_DECCAN',
      district: 'Mysuru',
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      region_cluster: 'SOUTH_DECCAN',
      district: 'Mysuru',
    });
  });

  it.each([
    { latitude: 91 },
    { latitude: -90.5 },
    { longitude: 180.1 },
    { longitude: -181 },
  ])('rejects coordinates off the globe: %o', async (body) => {
    expect((await update(body)).status).toBe(422);
  });

  it('accepts coordinates on the globe', async () => {
    expect((await update({ latitude: 28.6, longitude: 77.2 })).status).toBe(
      200,
    );
  });

  it('rejects an unknown region', async () => {
    expect((await update({ region_cluster: 'MARS' })).status).toBe(422);
  });

  describe('profile photo', () => {
    const uuid = '0f8fad5b-d9cb-469f-a165-70867728950e';

    it("saves the user's own avatar key and returns it", async () => {
      const key = `avatars/${user.id}/${uuid}.jpg`;
      const res = await update({ avatar_key: key });
      expect(res.status).toBe(200);
      expect(res.body.data.avatar_key).toBe(key);
    });

    it('clears the photo with null', async () => {
      await update({ avatar_key: `avatars/${user.id}/${uuid}.jpg` });
      const res = await update({ avatar_key: null });
      expect(res.status).toBe(200);
      expect(res.body.data.avatar_key).toBeNull();
    });

    it("refuses someone else's photo or a non-avatar image", async () => {
      expect(
        (await update({ avatar_key: `avatars/someone-else/${uuid}.jpg` }))
          .status,
      ).toBe(422);
      expect(
        (await update({ avatar_key: `journal/${user.id}/${uuid}.jpg` })).status,
      ).toBe(422);
      expect((await update({ avatar_key: 'https://evil/x.jpg' })).status).toBe(
        422,
      );
    });
  });
});
