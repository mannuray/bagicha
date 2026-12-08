import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { hashPassword } from '../../src/modules/admin/admin-password';
import { DISTRICTS } from '../../src/modules/regions';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from './app';
import { clearRateLimitKeys, resetDb, seedUser, tokenFor } from './fixtures';

const PASSWORD = 'a long test password';
const BAD_METHOD = 'ZZ_ADMIN_TEST_METHOD';
const DRAFT_CROP = 'zz_admin_ref_draft';
const BAD_CROP = 'zz_admin_ref_bad';
const REGION_ORDER = [
  'NORTH_INDIA',
  'EAST_INDIA',
  'WEST_INDIA',
  'CENTRAL_INDIA',
  'SOUTH_DECCAN',
  'COASTAL_HUMID',
  'HILLS_COOL',
];

interface RegionRow {
  key: string;
  climate_group: string;
  states: number;
  districts: number;
  gardeners: number;
}

describe('admin reference', () => {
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
    await prisma.catalogueMethod.deleteMany({ where: { key: BAD_METHOD } });
    await prisma.catalogueCrop.deleteMany({
      where: { id: { in: [DRAFT_CROP, BAD_CROP] } },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (path: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/admin/reference${path}`)
      .set('Authorization', `Bearer ${token}`);

  describe('regions', () => {
    it('lists the seven regions with climate group, counts and gardeners', async () => {
      await seedUser(prisma, { region_cluster: 'SOUTH_DECCAN' });
      await seedUser(prisma, { region_cluster: null, district: 'Patna' });

      const res = await get('/regions');
      expect(res.status).toBe(200);
      const rows = res.body.data as RegionRow[];
      expect(rows.map((r) => r.key)).toEqual(REGION_ORDER);
      const row = (key: string) => rows.find((r) => r.key === key)!;
      expect(row('NORTH_INDIA').climate_group).toBe('PLAINS');
      expect(row('SOUTH_DECCAN').climate_group).toBe('PENINSULAR');
      expect(row('HILLS_COOL').climate_group).toBe('HILLS');
      expect(row('EAST_INDIA').gardeners).toBe(1);
      expect(row('SOUTH_DECCAN').gardeners).toBe(1);
      expect(row('NORTH_INDIA').gardeners).toBe(0);
      const north = DISTRICTS.filter(
        (d) => d.region === 'NORTH_INDIA' && d.selectable !== false,
      );
      expect(row('NORTH_INDIA').districts).toBe(north.length);
      expect(row('NORTH_INDIA').states).toBe(
        new Set(north.map((d) => d.state)).size,
      );
    });

    it("shows a region's states, districts, fruit trees and season tips", async () => {
      const res = await get('/regions/NORTH_INDIA');
      expect(res.status).toBe(200);
      const region = res.body.data as {
        key: string;
        climate_group: string;
        state_list: Array<{ name: string; districts: string[] }>;
        fruit_types: Array<{
          key: string;
          status: string;
          same_as: string | null;
        }>;
        season_guide: { key: string; status: string } | null;
      };
      expect(region.key).toBe('NORTH_INDIA');
      const names = region.state_list.map((s) => s.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
      const punjab = region.state_list.find((s) => s.name === 'Punjab')!;
      expect(punjab.districts).toContain('Ludhiana');
      expect(punjab.districts).toEqual(
        [...punjab.districts].sort((a, b) => a.localeCompare(b)),
      );
      const hidden = new Set(
        DISTRICTS.filter((d) => d.selectable === false).map((d) => d.name),
      );
      const listed = region.state_list.flatMap((s) => s.districts);
      expect(listed.some((d) => hidden.has(d))).toBe(false);
      expect(region.fruit_types).toContainEqual(
        expect.objectContaining({ key: 'mango', status: 'APPROVED' }),
      );
      expect(region.season_guide).toEqual({
        key: 'NORTH_INDIA',
        status: 'APPROVED',
      });
    });

    it('marks a fruit tree that borrows another region’s calendar', async () => {
      const res = await get('/regions/EAST_INDIA');
      const mango = (
        res.body.data.fruit_types as Array<{
          key: string;
          same_as: string | null;
        }>
      ).find((f) => f.key === 'mango');
      expect(mango?.same_as).toBe('NORTH_INDIA');
    });

    it('an empty region shows zeros', async () => {
      const res = await get('/regions/HILLS_COOL');
      expect(res.status).toBe(200);
      expect(res.body.data.gardeners).toBe(0);
    });

    it('says when there is no such region', async () => {
      for (const key of ['MARS', 'north_india']) {
        const res = await get(`/regions/${key}`);
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe('REGION_NOT_FOUND');
      }
    });

    it('is closed to app user tokens', async () => {
      const gardener = await seedUser(prisma);
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/reference/regions')
        .set('Authorization', `Bearer ${tokenFor(app, gardener)}`);
      expect(res.status).toBe(401);
    });
  });

  describe('growing methods and care steps', () => {
    const tomato = {
      key: 'tomato',
      name: 'Tomato',
      kind: 'crops',
      status: 'APPROVED',
    };

    it('lists growing methods with the crops that use them', async () => {
      const res = await get('/methods');
      expect(res.status).toBe(200);
      const nursery = res.body.data.find(
        (m: { key: string }) => m.key === 'NURSERY_TRANSPLANT',
      );
      expect(nursery).toMatchObject({
        status: 'APPROVED',
        readable: true,
        journey: 'NURSERY',
        label: expect.any(String),
        short: expect.any(String),
      });
      expect(nursery.used_by).toContainEqual(tomato);
      expect(
        nursery.used_by.every((c: { kind: string }) =>
          ['crops', 'flowers'].includes(c.kind),
        ),
      ).toBe(true);
    });

    it('lists care steps with the crops that use them', async () => {
      const res = await get('/care-steps');
      expect(res.status).toBe(200);
      const stake = res.body.data.find(
        (c: { key: string }) => c.key === 'stake',
      );
      expect(stake).toMatchObject({ status: 'APPROVED', readable: true });
      expect(stake.title).toContain('{name}');
      expect(stake.label_title).toEqual(expect.any(String));
      expect(stake.used_by).toContainEqual(tomato);
    });

    it('lists a draft crop with its status and leaves out a crop it cannot read', async () => {
      const {
        id: _id,
        created_at: _c,
        updated_at: _u,
        ...tomatoRow
      } = await prisma.catalogueCrop.findUniqueOrThrow({
        where: { id: 'tomato' },
      });
      await prisma.catalogueCrop.create({
        data: {
          ...tomatoRow,
          id: DRAFT_CROP,
          name: 'Draft tomato',
          status: 'DRAFT',
          sort_order: 9998,
          data: tomatoRow.data ?? {},
        },
      });
      await prisma.catalogueCrop.create({
        data: {
          id: BAD_CROP,
          kind: 'CROP',
          name: 'Bad crop',
          family: 'Testaceae',
          method: 'NURSERY_TRANSPLANT',
          status: 'DRAFT',
          sort_order: 9999,
          data: {},
        },
      });
      const nursery = (await get('/methods')).body.data.find(
        (m: { key: string }) => m.key === 'NURSERY_TRANSPLANT',
      );
      expect(nursery.used_by).toContainEqual({
        key: DRAFT_CROP,
        name: 'Draft tomato',
        kind: 'crops',
        status: 'DRAFT',
      });
      expect(
        nursery.used_by.some((c: { key: string }) => c.key === BAD_CROP),
      ).toBe(false);
    });

    it('lists a method row it cannot read', async () => {
      await prisma.catalogueMethod.create({
        data: {
          key: BAD_METHOD,
          journey: 'DIRECT',
          status: 'DRAFT',
          data: { nope: 1 },
        },
      });
      const res = await get('/methods');
      expect(res.status).toBe(200);
      expect(
        res.body.data.find((m: { key: string }) => m.key === BAD_METHOD),
      ).toMatchObject({ readable: false, label: null, used_by: [] });
    });
  });
});
