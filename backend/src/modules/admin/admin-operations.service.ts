import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { addDays, Clock, istDayStart } from '../../common/time';
import { AdminInsightsRepository } from './admin-insights.repository';
import {
  OPERATIONS_DAYS,
  toAiUsage,
  toDeletionQueue,
  toReminderDays,
  type AiUsageView,
  type DeletionView,
  type GeminiPrices,
  type ReminderDay,
} from './views/admin-operations.view';

/** AI use, reminders sent and the erasure queue, for the console's Operations page. */
@Injectable()
export class AdminOperationsService {
  constructor(
    private readonly insights: AdminInsightsRepository,
    private readonly clock: Clock,
    private readonly config: ConfigService,
  ) {}

  async ai(): Promise<AiUsageView> {
    const now = this.clock.now();
    const calls = await this.insights.aiCallsSince(this.windowStart(now));
    return toAiUsage(calls, now, this.prices());
  }

  async reminders(): Promise<{ days: ReminderDay[] }> {
    const now = this.clock.now();
    const sends = await this.insights.reminderSendsSince(this.windowStart(now));
    return { days: toReminderDays(sends, now) };
  }

  async deletions(): Promise<DeletionView[]> {
    return toDeletionQueue(await this.insights.deletionQueue());
  }

  /** The start of the oldest IST day shown. */
  private windowStart(now: Date): Date {
    return istDayStart(addDays(now, -(OPERATIONS_DAYS - 1)));
  }

  /** Both prices, or null when either is unset (env validation already refused bad ones). */
  private prices(): GeminiPrices | null {
    const input = this.price('GEMINI_PRICE_INPUT_PER_M');
    const output = this.price('GEMINI_PRICE_OUTPUT_PER_M');
    return input === null || output === null
      ? null
      : { input_per_m: input, output_per_m: output };
  }

  private price(key: string): number | null {
    const raw = this.config.get<string>(key)?.trim();
    return raw ? Number(raw) : null;
  }
}
