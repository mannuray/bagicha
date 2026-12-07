import { aiTurns, savedReply } from './plant-chat-history';

const turn = (
  role: 'USER' | 'ASSISTANT',
  text: string,
  photo_keys: string[] = [],
) => ({ role, text, photo_keys });

describe('what the AI re-reads', () => {
  it('labels photos with their keys, so a story card can name one', () => {
    expect(
      aiTurns([turn('USER', 'Gum here', ['chat/u1/a.jpg'])], {
        text: 'Painted it',
        photoKeys: ['chat/u1/b.jpg'],
        images: [],
      }),
    ).toEqual([
      { role: 'user', text: 'Gum here\n[photos: chat/u1/a.jpg]' },
      { role: 'user', text: 'Painted it\n[photos: chat/u1/b.jpg]', images: [] },
    ]);
  });

  it('never sends an empty turn', () => {
    const turns = aiTurns(
      [turn('USER', '', ['chat/u1/a.jpg']), turn('ASSISTANT', '')],
      { text: '', photoKeys: [], images: [] },
    );
    expect(turns.map((t) => t.text)).toEqual([
      '[photos: chat/u1/a.jpg]',
      '(no reply)',
      '(photo)',
    ]);
  });

  it('keeps the first message and the latest 20 turns', () => {
    const past = Array.from({ length: 25 }, (_, i) =>
      turn(i % 2 ? 'ASSISTANT' : 'USER', `m${i}`),
    );
    const sent = aiTurns(past, { text: 'now', photoKeys: [], images: [] });
    expect(sent.map((t) => t.text)).toEqual([
      'm0',
      ...past.slice(-20).map((t) => t.text),
      'now',
    ]);
  });
});

describe('the reply that is saved', () => {
  it('keeps real words', () =>
    expect(savedReply('  Scrape it. ', 0)).toBe('Scrape it.'));
  it('says the cards are below when the AI only suggested cards', () =>
    expect(savedReply('', 2)).toBe('I’ve added suggestions below.'));
  it('refuses an empty reply with no cards, so nothing is saved or counted', () =>
    expect(savedReply(' ', 0)).toBeNull());
});
