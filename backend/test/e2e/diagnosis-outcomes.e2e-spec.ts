import { INestApplication } from '@nestjs/common';
import { PrismaClient, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from './app';
import { resetDb, seedPlant, seedUser, tokenFor } from './fixtures';

/** Recent diagnoses for the Scan screen: the caller's own, newest first, a few fields only. */
describe('GET /diagnosis/outcomes', () => {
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

  async function seedOutcome(
    plantId: string,
    eventAt: string,
    issue: 'DISEASE' | 'PEST' = 'DISEASE',
  ) {
    const session = await prisma.diagnosisSession.create({
      data: { subject_type: 'TREE', subject_id: plantId, plant_id: plantId },
    });
    return prisma.diagnosisOutcome.create({
      data: {
        session_id: session.id,
        plant_id: plantId,
        event_at: new Date(eventAt),
        primary_issue: issue,
        severity: 'MEDIUM',
        reasoning_summary: 'Gum oozing from the bark',
      },
    });
  }

  const get = (who: User, query = '') =>
    request(app.getHttpServer())
      .get(`/api/v1/diagnosis/outcomes${query}`)
      .set('Authorization', `Bearer ${tokenFor(app, who)}`);

  it('lists the caller’s diagnoses newest first, with only the fields the screen needs', async () => {
    const orange = await seedPlant(prisma, user.id);
    const mango = await seedPlant(prisma, user.id);
    await seedOutcome(orange.id, '2026-12-01T05:00:00Z');
    const newest = await seedOutcome(mango.id, '2026-12-03T05:00:00Z', 'PEST');

    const res = await get(user);

    expect(res.status).toBe(200);
    const items = res.body.data.items;
    expect(items.map((o: { plant_id: string }) => o.plant_id)).toEqual([
      mango.id,
      orange.id,
    ]);
    expect(Object.keys(items[0]).sort()).toEqual([
      'event_at',
      'id',
      'plant_id',
      'primary_issue',
      'severity',
    ]);
    expect(items[0]).toMatchObject({
      id: newest.id,
      primary_issue: 'PEST',
      severity: 'MEDIUM',
    });
  });

  it('never shows another gardener’s diagnoses', async () => {
    const other = await seedUser(prisma);
    const theirs = await seedPlant(prisma, other.id);
    await seedOutcome(theirs.id, '2026-12-02T05:00:00Z');

    const res = await get(user);

    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([]);
  });

  it('returns 5 by default and at most 20', async () => {
    const plant = await seedPlant(prisma, user.id);
    for (let d = 1; d <= 22; d += 1)
      await seedOutcome(
        plant.id,
        `2026-11-${String(d).padStart(2, '0')}T05:00:00Z`,
      );

    expect((await get(user)).body.data.items).toHaveLength(5);
    expect((await get(user, '?limit=50')).body.data.items).toHaveLength(20);
  });

  it('needs a signed-in user', async () => {
    const res = await request(app.getHttpServer()).get(
      '/api/v1/diagnosis/outcomes',
    );
    expect(res.status).toBe(401);
  });
});
