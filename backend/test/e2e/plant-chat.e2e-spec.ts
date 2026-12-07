import { INestApplication } from '@nestjs/common';
import { PrismaClient, User } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from './app';
import { withFakeAi } from './fakes';
import {
  clearRateLimitKeys,
  resetDb,
  seedPlant,
  seedUser,
  tokenFor,
} from './fixtures';

const FILE = '3f2c9a1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.jpg';

/** Plant chat: the AI suggests cards, the gardener decides (docs/superpowers/specs/2026-12-07-plant-chat-design.md). */
describe('plant chat', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let user: User;
  let plantId: string;

  beforeAll(async () => {
    app = await createTestApp(withFakeAi);
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await resetDb(prisma);
    await clearRateLimitKeys();
    user = await seedUser(prisma);
    plantId = (await seedPlant(prisma, user.id)).id;
    process.env.PLANT_CHAT_ALLOWED_USERS = user.id;
  });
  afterAll(async () => {
    delete process.env.PLANT_CHAT_ALLOWED_USERS;
    await app.close();
  });

  const send = (body: object, who: User = user, plant = plantId) =>
    request(app.getHttpServer())
      .post(`/api/v1/plants/${plant}/chats/messages`)
      .set('Authorization', `Bearer ${tokenFor(app, who)}`)
      .send(body);

  describe('sending a message', () => {
    it('starts a chat and stores both turns', async () => {
      const res = await send({ text: 'Gum is oozing from the trunk' });

      expect(res.status).toBe(201);
      const chat = res.body.data;
      expect(chat).toMatchObject({ plant_id: plantId, read_only: false });
      expect(
        chat.turns.map((t: { role: string; text: string }) => [t.role, t.text]),
      ).toEqual([
        ['user', 'Gum is oozing from the trunk'],
        ['assistant', 'Fake plant-chat reply.'],
      ]);
      expect(chat.proposals).toEqual([]);
    });

    it('continues the same chat when its id is sent', async () => {
      const first = (await send({ text: 'Gum on the trunk' })).body.data;
      const res = await send({ chat_id: first.id, text: 'Scraped it' });
      expect(res.body.data.id).toBe(first.id);
      expect(res.body.data.turns).toHaveLength(4);
    });

    it('a reminder request comes back as a pending card', async () => {
      const res = await send({ text: 'please remind me to check it' });
      expect(res.body.data.proposals).toEqual([
        expect.objectContaining({
          kind: 'REMINDER',
          status: 'PENDING',
          payload: expect.objectContaining({
            title: 'Check the wound',
            type: 'INSPECT',
          }),
        }),
      ]);
      expect(await prisma.task.count()).toBe(0);
    });

    it('drops invalid proposals and keeps the reply', async () => {
      const res = await send({ text: 'badtool' });
      expect(res.status).toBe(201);
      expect(res.body.data.turns).toHaveLength(2);
      expect(res.body.data.proposals).toEqual([]);
    });

    it('a failed reply saves nothing and does not count', async () => {
      const res = await send({ text: 'this will fail' });
      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('AI_PROVIDER_ERROR');
      expect(await prisma.plantChatTurn.count()).toBe(0);
      expect(await prisma.plantChat.count()).toBe(0);
    });

    it('rejects a photo key that is not the caller’s chat upload', async () => {
      const other = await seedUser(prisma);
      for (const key of [
        `chat/${other.id}/${FILE}`,
        `journal/${user.id}/${FILE}`,
      ]) {
        const res = await send({ text: 'look', photo_keys: [key] });
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe('MEDIA_NOT_FOUND');
      }
      expect(await prisma.plantChatTurn.count()).toBe(0);
    });

    it('refuses more than 3 photos and an empty message', async () => {
      const keys = [1, 2, 3, 4].map(() => `chat/${user.id}/${FILE}`);
      expect((await send({ text: 'x', photo_keys: keys })).status).toBe(422);
      const empty = await send({ text: '  ' });
      expect(empty.status).toBe(422);
      expect(empty.body.error.code).toBe('PLANT_CHAT_EMPTY');
    });

    it('the 41st message of the India day is refused with PLANT_CHAT_DAILY_LIMIT', async () => {
      const chat = await prisma.plantChat.create({
        data: { user_id: user.id, plant_id: plantId },
      });
      await prisma.plantChatTurn.createMany({
        data: Array.from({ length: 40 }, () => ({
          chat_id: chat.id,
          role: 'USER' as const,
          text: 'q',
        })),
      });
      const res = await send({ text: 'one more' });
      expect(res.status).toBe(429);
      expect(res.body.error.code).toBe('PLANT_CHAT_DAILY_LIMIT');
    });

    it('a user not on the allow-list gets PLANT_CHAT_NOT_ALLOWED', async () => {
      process.env.PLANT_CHAT_ALLOWED_USERS = 'someone-else';
      const res = await send({ text: 'hello' });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('PLANT_CHAT_NOT_ALLOWED');
    });

    it('ended plant is read-only', async () => {
      await prisma.plant.update({
        where: { id: plantId },
        data: { ended_at: new Date(), end_reason: 'UNKNOWN_CAUSE' },
      });
      const res = await send({ text: 'hello' });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('PLANT_ENDED');
    });

    it('another user’s plant or chat is not found', async () => {
      const other = await seedUser(prisma);
      process.env.PLANT_CHAT_ALLOWED_USERS = `${user.id},${other.id}`;
      const mine = (await send({ text: 'hi' })).body.data;

      expect((await send({ text: 'hi' }, other)).status).toBe(404);
      const otherPlant = (await seedPlant(prisma, other.id)).id;
      const res = await send(
        { chat_id: mine.id, text: 'hi' },
        other,
        otherPlant,
      );
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('PLANT_CHAT_NOT_FOUND');
    });
  });

  describe('cards', () => {
    const decide = (
      chatId: string,
      proposalId: string,
      action: 'accept' | 'dismiss',
      body: object = {},
    ) =>
      request(app.getHttpServer())
        .post(`/api/v1/plant-chats/${chatId}/proposals/${proposalId}/${action}`)
        .set('Authorization', `Bearer ${tokenFor(app, user)}`)
        .send(body);
    const cardFrom = async (text: string) => {
      const chat = (await send({ text })).body.data;
      return { chatId: chat.id as string, card: chat.proposals[0] };
    };
    const tasks = () =>
      request(app.getHttpServer())
        .get('/api/v1/ledger/tasks')
        .set('Authorization', `Bearer ${tokenFor(app, user)}`);

    it('accepting a reminder card adds one AI_CHAT task that links back to the chat', async () => {
      const { chatId, card } = await cardFrom('remind me');
      const res = await decide(chatId, card.id, 'accept');

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: 'ACCEPTED' });
      const list = (await tasks()).body.data;
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({
        title: 'Check the wound',
        source: 'AI_CHAT',
        chat_id: chatId,
      });
      expect(res.body.data.result_id).toBe(list[0].id);
    });

    it('Change: the edited title and date are used', async () => {
      const { chatId, card } = await cardFrom('remind me');
      const due = new Date(Date.now() + 10 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      await decide(chatId, card.id, 'accept', {
        title: 'Look for fresh gum',
        due_date: due,
      });
      const [task] = (await tasks()).body.data;
      expect(task.title).toBe('Look for fresh gum');
      expect(task.due_date.slice(0, 10)).toBe(due);
    });

    it('a date beyond a year is refused and nothing is saved', async () => {
      const { chatId, card } = await cardFrom('remind me');
      const res = await decide(chatId, card.id, 'accept', {
        due_date: '2099-01-01',
      });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('PLANT_CHAT_DATE_OUT_OF_RANGE');
      expect(await prisma.task.count()).toBe(0);
      expect(
        (
          await prisma.plantChatProposal.findUniqueOrThrow({
            where: { id: card.id },
          })
        ).status,
      ).toBe('PENDING');
    });

    it('accepting twice saves once', async () => {
      const { chatId, card } = await cardFrom('remind me');
      const [a, b] = await Promise.all([
        decide(chatId, card.id, 'accept'),
        decide(chatId, card.id, 'accept'),
      ]);
      expect([a.status, b.status]).toEqual([200, 200]);
      expect(await prisma.task.count()).toBe(1);
    });

    it('a story card adds a TREATMENT entry and no reminder', async () => {
      const { chatId, card } = await cardFrom('add it to the story');
      await decide(chatId, card.id, 'accept');
      const entries = await prisma.journalEntry.findMany({
        where: { plant_id: plantId },
      });
      expect(entries.map((e) => [e.type, e.content])).toEqual([
        ['TREATMENT', 'Scraped the wound and painted Bordeaux paste'],
      ]);
      expect(await prisma.task.count()).toBe(0);
    });

    it('a diagnosis card adds an outcome and no tasks', async () => {
      const { chatId, card } = await cardFrom('please diagnose');
      const res = await decide(chatId, card.id, 'accept');
      expect(res.status).toBe(200);
      expect(await prisma.task.count()).toBe(0);
      const recent = await request(app.getHttpServer())
        .get('/api/v1/diagnosis/outcomes')
        .set('Authorization', `Bearer ${tokenFor(app, user)}`);
      expect(recent.body.data.items).toEqual([
        expect.objectContaining({
          id: res.body.data.result_id,
          primary_issue: 'DISEASE',
          severity: 'MEDIUM',
        }),
      ]);
    });

    it('dismiss marks it dismissed and saves nothing', async () => {
      const { chatId, card } = await cardFrom('remind me');
      const res = await decide(chatId, card.id, 'dismiss');
      expect(res.body.data.status).toBe('DISMISSED');
      expect(await prisma.task.count()).toBe(0);
      const after = await decide(chatId, card.id, 'accept');
      expect(after.body.data.status).toBe('DISMISSED');
      expect(await prisma.task.count()).toBe(0);
    });

    it('ended plant is read-only for cards too', async () => {
      const { chatId, card } = await cardFrom('remind me');
      await prisma.plant.update({
        where: { id: plantId },
        data: { ended_at: new Date(), end_reason: 'UNKNOWN_CAUSE' },
      });
      const res = await decide(chatId, card.id, 'accept');
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('PLANT_ENDED');
    });

    it('another user’s card is not found', async () => {
      const { chatId, card } = await cardFrom('remind me');
      const other = await seedUser(prisma);
      process.env.PLANT_CHAT_ALLOWED_USERS = `${user.id},${other.id}`;
      const res = await request(app.getHttpServer())
        .post(`/api/v1/plant-chats/${chatId}/proposals/${card.id}/accept`)
        .set('Authorization', `Bearer ${tokenFor(app, other)}`)
        .send({});
      expect(res.status).toBe(404);
    });
  });

  describe('reading chats', () => {
    const get = (path: string, who: User = user) =>
      request(app.getHttpServer())
        .get(`/api/v1${path}`)
        .set('Authorization', `Bearer ${tokenFor(app, who)}`);

    it('lists a plant’s chats newest first, with their first words', async () => {
      const older = (await send({ text: 'Gum on the trunk' })).body.data;
      const newer = (await send({ text: 'Leaves curling' })).body.data;
      await prisma.plantChat.update({
        where: { id: older.id },
        data: { updated_at: new Date(Date.now() - 86_400_000) },
      });

      const res = await get(`/plants/${plantId}/chats`);
      expect(res.status).toBe(200);
      expect(res.body.data.items).toEqual([
        {
          id: newer.id,
          first_text: 'Leaves curling',
          updated_at: expect.any(String),
        },
        {
          id: older.id,
          first_text: 'Gum on the trunk',
          updated_at: expect.any(String),
        },
      ]);
    });

    it('opens a chat with its turns and cards', async () => {
      const chat = (await send({ text: 'remind me' })).body.data;
      const res = await get(`/plant-chats/${chat.id}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        id: chat.id,
        read_only: false,
        turns: [{ role: 'user' }, { role: 'assistant' }],
        proposals: [{ kind: 'REMINDER', status: 'PENDING' }],
      });
    });

    it('another user’s chat or plant list is not found', async () => {
      const chat = (await send({ text: 'hi' })).body.data;
      const other = await seedUser(prisma);
      expect((await get(`/plant-chats/${chat.id}`, other)).status).toBe(404);
      expect((await get(`/plants/${plantId}/chats`, other)).status).toBe(404);
    });

    it('after the plant ends, the chat still opens, read-only', async () => {
      const chat = (await send({ text: 'hi' })).body.data;
      await prisma.plant.update({
        where: { id: plantId },
        data: { ended_at: new Date(), end_reason: 'UNKNOWN_CAUSE' },
      });
      const res = await get(`/plant-chats/${chat.id}`);
      expect(res.status).toBe(200);
      expect(res.body.data.read_only).toBe(true);
    });

    it('after access is removed, the chat still opens, read-only', async () => {
      const chat = (await send({ text: 'hi' })).body.data;
      process.env.PLANT_CHAT_ALLOWED_USERS = '';
      const res = await get(`/plant-chats/${chat.id}`);
      expect(res.status).toBe(200);
      expect(res.body.data.read_only).toBe(true);
      expect((await get(`/plants/${plantId}/chats`)).status).toBe(200);
    });
  });
});
