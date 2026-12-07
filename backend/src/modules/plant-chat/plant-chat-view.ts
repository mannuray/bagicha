import type { ChatWithEverything } from './plant-chat.repository';

/** Signs a photo key for the viewer. */
export type PhotoSigner = (key: string) => Promise<string>;

/** A chat as the app sees it, built field by field. */
export async function toPlantChatView(
  chat: ChatWithEverything,
  readOnly: boolean,
  sign: PhotoSigner,
) {
  return {
    id: chat.id,
    plant_id: chat.plant_id,
    read_only: readOnly,
    turns: await Promise.all(
      chat.turns.map(async (t) => ({
        id: t.id,
        role: t.role === 'USER' ? ('user' as const) : ('assistant' as const),
        text: t.text,
        photos: await Promise.all(
          t.photo_keys.map(async (key) => ({ key, url: await sign(key) })),
        ),
        created_at: t.created_at.toISOString(),
      })),
    ),
    proposals: chat.proposals.map(toProposalView),
  };
}

export function toProposalView(p: ChatWithEverything['proposals'][number]) {
  return {
    id: p.id,
    turn_id: p.turn_id,
    kind: p.kind,
    status: p.status,
    payload: p.payload,
    result_id: p.result_id,
  };
}

export type PlantChatView = Awaited<ReturnType<typeof toPlantChatView>>;
