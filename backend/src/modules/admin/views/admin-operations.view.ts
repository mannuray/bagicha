import type { AiFeature } from '../../../common/observability';
import { addDays, istDateKey } from '../../../common/time';

/** How many IST days the operations page shows. */
export const OPERATIONS_DAYS = 30;
const AI_FEATURES: readonly AiFeature[] = [
  'identify',
  'diagnose',
  'ask_ai',
  'plant_chat',
];

/** One recorded Gemini request, with only what the page adds up. */
export interface AiCallRow {
  feature: AiFeature;
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  outcome: 'ok' | 'error' | 'invalid_response';
  created_at: Date;
}

/** US dollars per million tokens. */
export interface GeminiPrices {
  input_per_m: number;
  output_per_m: number;
}

export interface AiUsage {
  calls: number;
  /** Errors and unusable answers. */
  failed: number;
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  /** Estimated at today's prices; null when prices aren't set. */
  cost_usd: number | null;
}

export interface AiUsageView {
  priced: boolean;
  totals: { today: AiUsage; days_7: AiUsage; days_30: AiUsage };
  /** Newest first. */
  days: Array<{
    date: string;
    total: AiUsage;
    features: Record<AiFeature, AiUsage>;
  }>;
}

export interface ReminderSendCount {
  ist_date: string;
  slot: 'MORNING' | 'EVENING';
  count: number;
}

export interface ReminderDay {
  date: string;
  morning: number;
  evening: number;
}

export interface DeletionRow {
  id: string;
  email: string | null;
  name: string | null;
  deletion_requested_at: Date | null;
  deletion_due_at: Date;
}

export interface DeletionView {
  id: string;
  email: string | null;
  name: string | null;
  requested_at: string | null;
  due_at: string;
}

/** The last 30 IST date keys, today first. */
function dayKeys(now: Date): string[] {
  return Array.from({ length: OPERATIONS_DAYS }, (_, i) =>
    istDateKey(addDays(now, -i)),
  );
}

interface Tally {
  calls: number;
  failed: number;
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
}

const emptyTally = (): Tally => ({
  calls: 0,
  failed: 0,
  input_tokens: 0,
  output_tokens: 0,
  thinking_tokens: 0,
});

function add(into: Tally, from: Tally): void {
  into.calls += from.calls;
  into.failed += from.failed;
  into.input_tokens += from.input_tokens;
  into.output_tokens += from.output_tokens;
  into.thinking_tokens += from.thinking_tokens;
}

/** Thinking tokens are billed as output. */
function priced(tally: Tally, prices: GeminiPrices | null): AiUsage {
  const cost_usd = prices
    ? (tally.input_tokens * prices.input_per_m +
        (tally.output_tokens + tally.thinking_tokens) * prices.output_per_m) /
      1_000_000
    : null;
  return { ...tally, cost_usd };
}

/** AI use per IST day and feature for the last 30 days, with running totals. */
export function toAiUsage(
  calls: readonly AiCallRow[],
  now: Date,
  prices: GeminiPrices | null,
): AiUsageView {
  const keys = dayKeys(now);
  const byDay = new Map(
    keys.map((key) => [
      key,
      new Map(AI_FEATURES.map((f) => [f, emptyTally()] as const)),
    ]),
  );
  for (const call of calls) {
    const tally = byDay.get(istDateKey(call.created_at))?.get(call.feature);
    if (!tally) continue;
    add(tally, {
      calls: 1,
      failed: call.outcome === 'ok' ? 0 : 1,
      input_tokens: call.input_tokens,
      output_tokens: call.output_tokens,
      thinking_tokens: call.thinking_tokens,
    });
  }

  const dayTotals = keys.map((key) => {
    const total = emptyTally();
    for (const tally of byDay.get(key)!.values()) add(total, tally);
    return total;
  });
  const sumOf = (count: number) => {
    const total = emptyTally();
    for (const day of dayTotals.slice(0, count)) add(total, day);
    return priced(total, prices);
  };

  return {
    priced: prices !== null,
    totals: {
      today: sumOf(1),
      days_7: sumOf(7),
      days_30: sumOf(OPERATIONS_DAYS),
    },
    days: keys.map((date, i) => ({
      date,
      total: priced(dayTotals[i], prices),
      features: Object.fromEntries(
        AI_FEATURES.map((f) => [f, priced(byDay.get(date)!.get(f)!, prices)]),
      ) as Record<AiFeature, AiUsage>,
    })),
  };
}

/** Morning and evening reminders per IST day for the last 30 days, empty days included. */
export function toReminderDays(
  sends: readonly ReminderSendCount[],
  now: Date,
): ReminderDay[] {
  const days = dayKeys(now).map((date) => ({ date, morning: 0, evening: 0 }));
  const byDate = new Map(days.map((day) => [day.date, day]));
  for (const send of sends) {
    const day = byDate.get(send.ist_date);
    if (!day) continue;
    if (send.slot === 'MORNING') day.morning += send.count;
    else day.evening += send.count;
  }
  return days;
}

export function toDeletionQueue(rows: readonly DeletionRow[]): DeletionView[] {
  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    requested_at: row.deletion_requested_at?.toISOString() ?? null,
    due_at: row.deletion_due_at.toISOString(),
  }));
}
