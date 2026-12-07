import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { hashPassword } from '../../src/modules/admin/admin-password';
import { CATALOGUE_SEED } from '../../src/modules/catalogue';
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
const TEST_TYPE = 'zz_admin_test_fruit';

describe('admin: what gardeners grow', () => {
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

  afterEach(async () => {
    await prisma.catalogueFruitType.deleteMany({ where: { key: TEST_TYPE } });
  });

  afterAll(async () => {
    await app.close();
  });

  const overview = (query: Record<string, string> = {}) =>
    request(app.getHttpServer())
      .get('/api/v1/admin/plants/overview')
      .query(query)
      .set('Authorization', `Bearer ${token}`);

  /** Two Patna gardeners and one with no district. */
  async function garden() {
    const asha = await seedUser(prisma, { name: 'Asha', district: 'Patna' });
    const ravi = await seedUser(prisma, { name: 'Ravi', district: 'Patna' });
    const nodistrict = await seedUser(prisma, {
      name: 'Meena',
      district: null,
    });
    const tree = (userId: string, species: string) =>
      seedPlant(prisma, userId, {
        name: species,
        species,
        species_family: null,
      });
    await tree(asha.id, 'Mango');
    await tree(asha.id, 'Aam');
    await tree(ravi.id, 'Mango');
    await tree(nodistrict.id, 'Mango');
    await seedPlant(prisma, ravi.id, {
      name: 'Old mango',
      species: 'Mango',
      species_family: null,
      ended_at: new Date(),
      end_reason: 'WEATHER',
    });
    await tree(asha.id, 'Rudraksha');
    await tree(ravi.id, ' rudraksha ');
    await tree(asha.id, 'Banana');
    await seedPlant(prisma, ravi.id, {
      name: 'Tomatoes',
      species: 'Tomato',
      species_family: null,
      record_kind: 'CROP',
      crop_id: 'tomato',
    });
  }
  const row = (list: Array<{ key: string }>, key: string) =>
    list.find((r) => r.key === key);

  it('counts growing plants and gardeners per catalogue entry, most grown first', async () => {
    await garden();
    const res = await overview();
    expect(res.status).toBe(200);
    const { most_grown } = res.body.data;
    expect(most_grown[0]).toEqual({
      key: 'mango',
      name: 'Mango',
      plants: 4,
      gardeners: 3,
    });
    expect(row(most_grown, 'crop:tomato')).toEqual({
      key: 'crop:tomato',
      name: 'Tomato',
      plants: 1,
      gardeners: 1,
    });
    expect(row(most_grown, 'generic_perennial')).toBeUndefined();
  });

  it('filters by district, any letter case, leaving out gardeners with no district', async () => {
    await garden();
    const res = await overview({ district: 'patna' });
    expect(row(res.body.data.most_grown, 'mango')).toMatchObject({
      plants: 3,
      gardeners: 2,
    });
    expect(res.body.data.districts).toEqual(['Patna']);
  });

  it('lists what matched nothing in the catalogue, grouped by name', async () => {
    await garden();
    const { not_in_catalogue } = (await overview()).body.data;
    expect(not_in_catalogue).toEqual([
      {
        key: 'rudraksha',
        name: 'rudraksha',
        plants: 2,
        gardeners: 2,
        draft_exists: false,
      },
    ]);
  });

  it('says when a draft already covers an unmatched name', async () => {
    await garden();
    const mango = CATALOGUE_SEED.fruitTypes.find((f) => f.key === 'mango')!;
    await prisma.catalogueFruitType.create({
      data: {
        key: TEST_TYPE,
        status: 'DRAFT',
        sort_order: 9999,
        data: { match_aliases: ['rudraksha'], life: { ...mango.life } },
      },
    });
    const { not_in_catalogue } = (await overview()).body.data;
    expect(not_in_catalogue[0]).toMatchObject({
      key: 'rudraksha',
      draft_exists: true,
    });
  });

  it('lists fruit families gardeners grow whose care is not reviewed yet', async () => {
    await garden();
    const { care_not_reviewed } = (await overview()).body.data;
    expect(care_not_reviewed).toEqual([
      { key: 'banana', name: 'Banana', plants: 1, gardeners: 1 },
    ]);
  });

  it('shows counts only, never a gardener', async () => {
    await garden();
    const body = JSON.stringify((await overview()).body);
    for (const word of ['Asha', 'Ravi', 'Meena', '@example.test', 'user_id']) {
      expect(body).not.toContain(word);
    }
  });

  it('is closed to app user tokens', async () => {
    const gardener = await seedUser(prisma);
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/plants/overview')
      .set('Authorization', `Bearer ${tokenFor(app, gardener)}`);
    expect(res.status).toBe(401);
  });
});
