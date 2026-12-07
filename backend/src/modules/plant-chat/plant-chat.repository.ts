import { Injectable } from '@nestjs/common';
import {
  Prisma,
  PlantChatProposalKind,
  PlantChatProposalStatus,
  PlantChatRole,
  type PlantChat,
  type PlantChatProposal,
  type PlantChatTurn,
} from '@prisma/client';
import { Tx } from '../../common/prisma/transaction';
import { PrismaService } from '../../prisma/prisma.service';

export type ChatWithEverything = PlantChat & {
  turns: PlantChatTurn[];
  proposals: PlantChatProposal[];
  plant: { ended_at: Date | null };
};

export interface NewExchange {
  userId: string;
  plantId: string;
  /** null starts a new chat. */
  chatId: string | null;
  userText: string;
  photoKeys: string[];
  replyText: string;
  proposals: Array<{
    kind: PlantChatProposalKind;
    payload: Prisma.InputJsonValue;
  }>;
}

const EVERYTHING = {
  turns: { orderBy: { created_at: 'asc' } },
  proposals: { orderBy: { created_at: 'asc' } },
  plant: { select: { ended_at: true } },
} satisfies Prisma.PlantChatInclude;

/** Plant chats, always reached through the owner. Misses return null. */
@Injectable()
export class PlantChatRepository {
  constructor(private readonly prisma: PrismaService) {}

  private db(tx?: Tx) {
    return tx ?? this.prisma;
  }

  findOwned(
    userId: string,
    chatId: string,
    tx?: Tx,
  ): Promise<ChatWithEverything | null> {
    return this.db(tx).plantChat.findFirst({
      where: { id: chatId, user_id: userId },
      include: EVERYTHING,
    });
  }

  proposal(id: string): Promise<PlantChatProposal> {
    return this.prisma.plantChatProposal.findUniqueOrThrow({ where: { id } });
  }

  /** Moves a pending card to `status`; false when someone else already decided it. */
  async claim(
    id: string,
    status: PlantChatProposalStatus,
    at: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.plantChatProposal.updateMany({
      where: { id, status: PlantChatProposalStatus.PENDING },
      data: { status, decided_at: at },
    });
    return count === 1;
  }

  async setResult(id: string, resultId: string): Promise<void> {
    await this.prisma.plantChatProposal.update({
      where: { id },
      data: { result_id: resultId },
    });
  }

  /** Puts a claimed card back to pending after its write failed. */
  async release(id: string): Promise<void> {
    await this.prisma.plantChatProposal.update({
      where: { id },
      data: { status: PlantChatProposalStatus.PENDING, decided_at: null },
    });
  }

  /** A plant's chats, newest activity first, each with its opening message. */
  listForPlant(userId: string, plantId: string, take: number) {
    return this.prisma.plantChat.findMany({
      where: { user_id: userId, plant_id: plantId },
      orderBy: { updated_at: 'desc' },
      take,
      select: {
        id: true,
        updated_at: true,
        turns: {
          where: { role: PlantChatRole.USER },
          orderBy: { created_at: 'asc' },
          take: 1,
          select: { text: true },
        },
      },
    });
  }

  /** Gardener messages sent since `since`, across all their chats. */
  countUserTurnsSince(userId: string, since: Date): Promise<number> {
    return this.prisma.plantChatTurn.count({
      where: {
        role: PlantChatRole.USER,
        created_at: { gte: since },
        chat: { user_id: userId },
      },
    });
  }

  /** Writes one message and its reply (and the reply's cards); run it in a transaction. Returns the chat id. */
  async saveExchange(exchange: NewExchange, tx: Tx): Promise<string> {
    {
      const chatId =
        exchange.chatId ??
        (
          await tx.plantChat.create({
            data: { user_id: exchange.userId, plant_id: exchange.plantId },
          })
        ).id;
      await tx.plantChatTurn.create({
        data: {
          chat_id: chatId,
          role: PlantChatRole.USER,
          text: exchange.userText,
          photo_keys: exchange.photoKeys,
        },
      });
      const reply = await tx.plantChatTurn.create({
        data: {
          chat_id: chatId,
          role: PlantChatRole.ASSISTANT,
          text: exchange.replyText,
        },
      });
      if (exchange.proposals.length > 0) {
        await tx.plantChatProposal.createMany({
          data: exchange.proposals.map((p) => ({
            chat_id: chatId,
            turn_id: reply.id,
            kind: p.kind,
            payload: p.payload,
          })),
        });
      }
      // Touch the chat so lists sort by last activity.
      await tx.plantChat.update({
        where: { id: chatId },
        data: { updated_at: new Date() },
      });
      return chatId;
    }
  }
}
