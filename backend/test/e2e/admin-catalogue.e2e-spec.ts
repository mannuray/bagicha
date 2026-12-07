import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { hashPassword } from '../../src/modules/admin/admin-password';
import { CATALOGUE_SEED } from '../../src/modules/catalogue';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from './app';
import { clearRateLimitKeys, resetDb, seedUser, tokenFor } from './fixtures';

const PASSWORD = 'a long test password';
const TEST_CROP = 'zz_admin_test_crop';
/** A fruit type the seed gives no tree care at all. */
const UNCARED = CATALOGUE_SEED.fruitTypes.find(
  (f) => !CATALOGUE_SEED.treeCare.some((c) => c.family === f.key),
)!.key;

describe('admin catalogue', () => {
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
    await prisma.catalogueCrop.deleteMany({ where: { id: TEST_CROP } });
    await prisma.catalogueTreeCare.deleteMany({
      where: { family: UNCARED, status: 'DRAFT' },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (path: string, query: Record<string, string | number> = {}) =>
    request(app.getHttpServer())
      .get(`/api/v1/admin/catalogue${path}`)
      .query(query)
      .set('Authorization', `Bearer ${token}`);
  const keys = (res: request.Response) =>
    res.body.data.map((r: { key: string }) => r.key);
  const draftCrop = (data: object = {}) =>
    prisma.catalogueCrop.create({
      data: {
        id: TEST_CROP,
        kind: 'CROP',
        name: 'Test crop',
        family: 'Testaceae',
        method: 'DIRECT',
        status: 'DRAFT',
        sort_order: 9999,
        data,
      },
    });

  it('sums up the version and the entries by status', async () => {
    const res = await get('');
    expect(res.status).toBe(200);
    expect(res.body.data.version).toBeGreaterThan(0);
    expect(res.body.data.counts.APPROVED).toBeGreaterThan(0);
    expect(Object.keys(res.body.data.counts).sort()).toEqual([
      'APPROVED',
      'DRAFT',
      'RETIRED',
    ]);
  });

  it('lists vegetables 20 a page, readable, with their journey', async () => {
    const res = await get('/crops');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(20);
    expect(res.body.pagination).toMatchObject({
      page_size: 20,
      total_items: CATALOGUE_SEED.crops.filter((c) => c.kind === 'CROP').length,
    });
    const tomato = (await get('/crops', { q: 'tomato' })).body.data[0];
    expect(tomato).toEqual({
      key: 'tomato',
      name: 'Tomato',
      hindi_name: 'टमाटर',
      family: CATALOGUE_SEED.crops.find((c) => c.id === 'tomato')!.family,
      journey: 'NURSERY',
      status: 'APPROVED',
      readable: true,
    });
  });

  it('lists seasonal flowers apart from vegetables', async () => {
    const res = await get('/flowers', { page_size: 100 });
    const flowers = CATALOGUE_SEED.crops.filter((c) => c.kind === 'FLOWER');
    expect(keys(res).sort()).toEqual(flowers.map((c) => c.id).sort());
  });

  it('finds an entry by alias or Hindi name, any letter case, and treats % as text', async () => {
    expect(keys(await get('/crops', { q: 'TAMATAR' }))).toEqual(['tomato']);
    expect(keys(await get('/crops', { q: 'टमाटर' }))).toEqual(['tomato']);
    expect(keys(await get('/crops', { q: '%' }))).toEqual([]);
    expect(keys(await get('/fruit-types', { q: 'langra' }))).toEqual(['mango']);
  });

  it('filters by status', async () => {
    await draftCrop();
    expect(keys(await get('/crops', { status: 'DRAFT' }))).toEqual([TEST_CROP]);
    expect((await get('/crops', { status: 'MAYBE' })).status).toBe(422);
  });

  it('lists an entry it cannot read, explains it, and still lists the rest', async () => {
    await draftCrop({});
    const list = await get('/crops', { page_size: 100 });
    expect(list.body.data).toContainEqual({
      key: TEST_CROP,
      name: TEST_CROP,
      hindi_name: null,
      family: null,
      journey: null,
      status: 'DRAFT',
      readable: false,
    });
    expect(
      list.body.data.filter((r: { readable: boolean }) => r.readable).length,
    ).toBeGreaterThan(30);
    const detail = await get(`/crops/${TEST_CROP}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data).toMatchObject({
      key: TEST_CROP,
      kind: 'crops',
      status: 'DRAFT',
      readable: false,
    });
    expect(detail.body.data.problems.join(' ')).toContain('windows');
  });

  it('opens a vegetable with its windows, method and care steps in words', async () => {
    const res = await get('/crops/tomato');
    expect(res.status).toBe(200);
    const { entry } = res.body.data;
    expect(res.body.data).toMatchObject({
      key: 'tomato',
      kind: 'crops',
      status: 'APPROVED',
      readable: true,
    });
    expect(entry.windows.PLAINS.length).toBeGreaterThan(0);
    expect(entry.method).toEqual({
      key: 'NURSERY_TRANSPLANT',
      journey: 'NURSERY',
      label: 'Nursery, then transplant',
      short: 'nursery',
      material: null,
    });
    expect(entry.care[0]).toEqual({
      key: 'stake',
      after: 'TRANSPLANTING',
      days: 20,
      title: 'Stake the {name} plants',
      label_title: 'Stake',
    });
    expect(entry).not.toHaveProperty('status');
  });

  it('opens a fruit type with its varieties and reviewed care', async () => {
    const res = await get('/fruit-types/mango');
    const { entry } = res.body.data;
    expect(entry.type).toMatchObject({ key: 'mango', cycle_start_month: 11 });
    expect(entry.varieties).toContainEqual({
      key: 'mango:malda',
      display_name: 'Mango (Malda)',
      variety: 'malda',
      hindi_name: 'आम (मालदा)',
      regions: ['east_india', 'north_india'],
      status: 'APPROVED',
    });
    expect(entry.care_reviewed).toBe(true);
    expect(entry.care).toMatchObject({ family: 'mango', status: 'APPROVED' });
  });

  it('says a fruit type has no reviewed care, also when its care is only a draft', async () => {
    const none = (await get(`/fruit-types/${UNCARED}`)).body.data.entry;
    expect(none).toMatchObject({ care: null, care_reviewed: false });
    await prisma.catalogueTreeCare.create({
      data: { family: UNCARED, status: 'DRAFT', data: {} },
    });
    const draft = (await get(`/fruit-types/${UNCARED}`)).body.data.entry;
    expect(draft.care_reviewed).toBe(false);
  });

  it('lists and opens perennial flowers, season tips and advice', async () => {
    expect(keys(await get('/perennial-flowers', { q: 'gulab' }))).toContain(
      'rose',
    );
    expect(
      (await get('/perennial-flowers/rose')).body.data.entry,
    ).toMatchObject({
      family: 'rose',
      name: CATALOGUE_SEED.perennialFlowers.find((f) => f.family === 'rose')!
        .name,
    });
    const regions = keys(await get('/season-guide'));
    expect(regions).toContain('NORTH_INDIA');
    expect(
      (await get('/season-guide/NORTH_INDIA')).body.data.entry.months,
    ).toHaveLength(12);
    const advice = CATALOGUE_SEED.advice[0];
    expect((await get(`/advice/${advice.key}`)).body.data.entry).toMatchObject({
      key: advice.key,
      en: advice.en,
    });
  });

  it('answers 404 for an unknown kind or entry', async () => {
    for (const path of ['/bogus', '/crops/zz_none', '/bogus/x']) {
      const res = await get(path);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('CATALOGUE_ENTRY_NOT_FOUND');
    }
  });

  it('is closed to app user tokens', async () => {
    const gardener = await seedUser(prisma);
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/catalogue/crops')
      .set('Authorization', `Bearer ${tokenFor(app, gardener)}`);
    expect(res.status).toBe(401);
  });
});
