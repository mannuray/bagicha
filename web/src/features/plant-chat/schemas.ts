import { z } from 'zod';

const photoSchema = z.object({ key: z.string(), url: z.string() });

export const chatTurnSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  photos: z.array(photoSchema),
  created_at: z.string(),
});
export type ChatTurn = z.infer<typeof chatTurnSchema>;

const proposalBase = {
  id: z.string(),
  turn_id: z.string(),
  status: z.enum(['PENDING', 'ACCEPTED', 'DISMISSED']),
  result_id: z.string().nullable(),
};

/** A card the AI suggested; nothing is saved until the gardener accepts it. */
export const proposalSchema = z.discriminatedUnion('kind', [
  z.object({
    ...proposalBase,
    kind: z.literal('REMINDER'),
    payload: z.object({ title: z.string(), due_date: z.string(), type: z.string(), why: z.string().nullable() }),
  }),
  z.object({
    ...proposalBase,
    kind: z.literal('STORY_ENTRY'),
    payload: z.object({ type: z.string(), text: z.string(), photo_key: z.string().nullish() }),
  }),
  z.object({
    ...proposalBase,
    kind: z.literal('DIAGNOSIS'),
    payload: z.object({ primary_issue: z.string(), severity: z.string(), summary: z.string() }),
  }),
]);
export type Proposal = z.infer<typeof proposalSchema>;

export const plantChatSchema = z.object({
  id: z.string(),
  plant_id: z.string(),
  /** The plant ended or chat access is gone: readable, nothing can be sent or accepted. */
  read_only: z.boolean(),
  turns: z.array(chatTurnSchema),
  proposals: z.array(proposalSchema),
});
export type PlantChat = z.infer<typeof plantChatSchema>;

export const plantChatListSchema = z.object({
  items: z.array(z.object({ id: z.string(), first_text: z.string(), updated_at: z.string() })),
});
export type PlantChatSummary = z.infer<typeof plantChatListSchema>['items'][number];

/** A reminder's edits from Change. */
export interface ReminderEdits {
  title?: string;
  due_date?: string;
}
