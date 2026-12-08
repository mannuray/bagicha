import { Injectable } from '@nestjs/common';
import type { AiFeature } from '../../common/observability';
import { PrismaService } from '../../prisma/prisma.service';

/** One request to the AI model, as recorded: no prompt, reply or user. */
export interface AiCallEntry {
  feature: AiFeature;
  model: string;
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  outcome: 'ok' | 'error' | 'invalid_response';
  duration_ms: number;
}

/** Where AI calls are recorded, for the console's AI use and cost. */
export abstract class AiCallLog {
  abstract record(entry: AiCallEntry): Promise<void>;
  /** Deletes records made before `cutoff`; returns how many. */
  abstract deleteBefore(cutoff: Date): Promise<number>;
}

@Injectable()
export class PrismaAiCallLog extends AiCallLog {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async record(entry: AiCallEntry): Promise<void> {
    await this.prisma.aiCall.create({ data: entry });
  }

  async deleteBefore(cutoff: Date): Promise<number> {
    const { count } = await this.prisma.aiCall.deleteMany({
      where: { created_at: { lt: cutoff } },
    });
    return count;
  }
}
