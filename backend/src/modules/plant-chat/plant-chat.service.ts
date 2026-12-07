import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { NotFoundError, ValidationError } from '../../common/errors';
import { TransactionRunner } from '../../common/prisma/transaction';
import { Clock } from '../../common/time';
import { AiProvider, type AiChatTurn } from '../ai';
import { MediaService } from '../media';
import { PlantRecordService } from '../plant-ledger';
import { PlantChatAccess } from './plant-chat.access.service';
import { PLANT_CHAT_HISTORY_TURNS } from './plant-chat-access';
import { buildPlantChatSystem } from './plant-chat-prompt';
import {
  parseProposal,
  PLANT_CHAT_TOOLS,
  type ParsedProposal,
} from './plant-chat-tools';
import {
  PlantChatRepository,
  type ChatWithEverything,
} from './plant-chat.repository';
import { toPlantChatView, type PlantChatView } from './plant-chat-view';

/** How many past chats a plant page lists. */
const CHAT_LIST_MAX = 20;
/** The opening words shown for each past chat. */
const FIRST_TEXT_MAX = 80;
/** Signed photo links last an hour; the app refetches the chat to renew them. */
const PHOTO_URL_SECONDS = 60 * 60;

export interface SendMessageInput {
  chatId?: string;
  text: string;
  photoKeys: string[];
}

/** Sends a gardener's message to the AI and stores the exchange, with any cards it suggested. */
@Injectable()
export class PlantChatService {
  constructor(
    private readonly chats: PlantChatRepository,
    private readonly access: PlantChatAccess,
    private readonly plants: PlantRecordService,
    private readonly ai: AiProvider,
    private readonly media: MediaService,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
    @InjectPinoLogger(PlantChatService.name)
    private readonly logger: PinoLogger,
  ) {}

  async send(
    userId: string,
    plantId: string,
    input: SendMessageInput,
  ): Promise<PlantChatView> {
    const text = input.text.trim();
    if (!text && input.photoKeys.length === 0) {
      throw new ValidationError(
        'PLANT_CHAT_EMPTY',
        'Write something or add a photo',
      );
    }
    this.access.assertCanUse(userId);
    await this.plants.assertGrowing(userId, plantId);
    const now = this.clock.now();
    await this.access.assertUnderDailyLimit(userId, now);
    const chat = input.chatId
      ? await this.ownedChat(userId, input.chatId, plantId)
      : null;
    const images = await Promise.all(
      input.photoKeys.map((key) =>
        this.media.readOwnImage(key, userId, 'chat'),
      ),
    );

    const context = await this.plants.getContextForAi(userId, plantId);
    const reply = await this.ai.chat({
      feature: 'plant_chat',
      system: buildPlantChatSystem(context, now),
      tools: PLANT_CHAT_TOOLS,
      turns: [...history(chat), { role: 'user', text, images }],
    });

    const chatPhotoKeys = [
      ...(chat?.turns.flatMap((t) => t.photo_keys) ?? []),
      ...input.photoKeys,
    ];
    const proposals = reply.toolCalls.flatMap((call) => {
      const parsed = parseProposal(call, { today: now, chatPhotoKeys });
      if (!parsed)
        this.logger.warn(
          { tool: call.name },
          'Dropped an invalid plant-chat card',
        );
      return parsed ? [parsed] : [];
    });

    const chatId = await this.transactions.run((tx) =>
      this.chats.saveExchange(
        {
          userId,
          plantId,
          chatId: chat?.id ?? null,
          userText: text,
          photoKeys: input.photoKeys,
          replyText: reply.text,
          proposals: proposals.map((p: ParsedProposal) => ({
            kind: p.kind,
            payload: p.payload,
          })),
        },
        tx,
      ),
    );
    return this.view(userId, chatId);
  }

  /** A plant's past chats; readable without access, so old chats never disappear. */
  async list(userId: string, plantId: string) {
    await this.plants.getOwnedOrThrow(userId, plantId);
    const rows = await this.chats.listForPlant(userId, plantId, CHAT_LIST_MAX);
    return {
      items: rows.map((c) => ({
        id: c.id,
        first_text: (c.turns[0]?.text ?? '').slice(0, FIRST_TEXT_MAX),
        updated_at: c.updated_at.toISOString(),
      })),
    };
  }

  /** The caller's chat, as the app shows it. */
  async view(userId: string, chatId: string): Promise<PlantChatView> {
    const chat = await this.chats.findOwned(userId, chatId);
    if (!chat) throw chatNotFound();
    const readOnly =
      chat.plant.ended_at !== null || !this.access.allowed(userId);
    return toPlantChatView(chat, readOnly, (key) =>
      this.media.getDownloadUrlFor(userId, key, PHOTO_URL_SECONDS),
    );
  }

  private async ownedChat(
    userId: string,
    chatId: string,
    plantId: string,
  ): Promise<ChatWithEverything> {
    const chat = await this.chats.findOwned(userId, chatId);
    if (!chat || chat.plant_id !== plantId) throw chatNotFound();
    return chat;
  }
}

function chatNotFound() {
  return new NotFoundError('PLANT_CHAT_NOT_FOUND', 'Chat not found');
}

/**
 * What the AI re-reads: the first message (it usually states the problem) and
 * the latest turns, words only; photos go with the message they came in.
 */
function history(chat: ChatWithEverything | null): AiChatTurn[] {
  if (!chat) return [];
  const turns = chat.turns;
  const recent = turns.slice(-PLANT_CHAT_HISTORY_TURNS);
  const kept = turns.length > recent.length ? [turns[0], ...recent] : recent;
  return kept.map((t) => ({
    role: t.role === 'USER' ? 'user' : 'model',
    text:
      t.photo_keys.length > 0
        ? `${t.text}\n[sent ${t.photo_keys.length} photo(s)]`
        : t.text,
  }));
}
