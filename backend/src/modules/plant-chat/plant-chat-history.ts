import type { AiChatTurn, AiImage } from '../ai';
import { PLANT_CHAT_HISTORY_TURNS } from './plant-chat-access';

interface PastTurn {
  role: 'USER' | 'ASSISTANT';
  text: string;
  photo_keys: string[];
}

export interface NewMessage {
  text: string;
  photoKeys: string[];
  images: AiImage[];
}

/** Words plus a "[photos: …]" line naming the keys, so a story card can point at one. */
function withPhotos(text: string, keys: string[]): string {
  const label = keys.length > 0 ? `[photos: ${keys.join(', ')}]` : '';
  return [text, label].filter(Boolean).join('\n');
}

/**
 * What the AI re-reads: the first message (it usually states the problem), the
 * latest turns and the new message. Old photos go as their keys only; no turn
 * is ever empty (Gemini refuses empty parts).
 */
export function aiTurns(past: PastTurn[], message: NewMessage): AiChatTurn[] {
  const recent = past.slice(-PLANT_CHAT_HISTORY_TURNS);
  const kept = past.length > recent.length ? [past[0], ...recent] : recent;
  return [
    ...kept.map(
      (t): AiChatTurn => ({
        role: t.role === 'USER' ? 'user' : 'model',
        text:
          withPhotos(t.text, t.photo_keys) ||
          (t.role === 'USER' ? '(photo)' : '(no reply)'),
      }),
    ),
    {
      role: 'user',
      text: withPhotos(message.text, message.photoKeys) || '(photo)',
      images: message.images,
    },
  ];
}

/**
 * The reply to store: the AI's words; a short line when it only suggested
 * cards; null when it said nothing at all (the send fails, nothing is saved).
 */
export function savedReply(text: string, cardCount: number): string | null {
  const words = text.trim();
  if (words) return words;
  return cardCount > 0 ? 'I’ve added suggestions below.' : null;
}
