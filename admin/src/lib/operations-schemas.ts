import { z } from 'zod';

const usageSchema = z.looseObject({
  calls: z.number(),
  failed: z.number(),
  input_tokens: z.number(),
  output_tokens: z.number(),
  thinking_tokens: z.number(),
  cost_usd: z.number().nullable(),
});
export type Usage = z.infer<typeof usageSchema>;

/** Feature columns, in the order the page shows them. */
export const AI_FEATURES = ['diagnose', 'identify', 'ask_ai', 'plant_chat'] as const;

export const aiUsageSchema = z.looseObject({
  priced: z.boolean(),
  totals: z.looseObject({ today: usageSchema, days_7: usageSchema, days_30: usageSchema }),
  days: z.array(
    z.looseObject({
      date: z.string(),
      total: usageSchema,
      features: z.looseObject({
        diagnose: usageSchema,
        identify: usageSchema,
        ask_ai: usageSchema,
        plant_chat: usageSchema,
      }),
    }),
  ),
});

export const reminderDaysSchema = z.looseObject({
  days: z.array(z.looseObject({ date: z.string(), morning: z.number(), evening: z.number() })),
});

export const deletionQueueSchema = z.array(
  z.looseObject({
    id: z.string(),
    email: z.string().nullable(),
    name: z.string().nullable(),
    requested_at: z.string().nullable(),
    due_at: z.string(),
  }),
);
