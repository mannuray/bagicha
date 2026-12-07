import { parseProposal, PLANT_CHAT_TOOLS } from './plant-chat-tools';

// 10:00 IST on 7 Dec 2026.
const today = new Date('2026-12-07T04:30:00Z');
const ctx = { today, chatPhotoKeys: ['chat/u1/a.jpg'] };
const reminder = (args: Record<string, unknown>) =>
  parseProposal({ name: 'propose_reminder', args }, ctx);

describe('plant chat tools', () => {
  it('offers the AI exactly the three card tools', () => {
    expect(PLANT_CHAT_TOOLS.map((t) => t.name)).toEqual([
      'propose_reminder',
      'propose_story_entry',
      'propose_diagnosis',
    ]);
  });

  describe('reminder cards', () => {
    it('turns "in 7 days" into a date on the India calendar', () => {
      expect(
        reminder({
          title: ' Check the wound ',
          due_in_days: 7,
          type: 'INSPECT',
          why: 'See if gum returns',
        }),
      ).toEqual({
        kind: 'REMINDER',
        payload: {
          title: 'Check the wound',
          due_date: '2026-12-14',
          type: 'INSPECT',
          why: 'See if gum returns',
        },
      });
    });

    it('accepts an exact date from today up to a year ahead', () => {
      expect(
        reminder({
          title: 'Second coat',
          due_date: '2027-01-05',
          type: 'TREAT',
        })?.payload,
      ).toMatchObject({ due_date: '2027-01-05', why: null });
      expect(
        reminder({ title: 'x', due_date: '2026-12-07', type: 'TREAT' }),
      ).not.toBeNull();
      expect(
        reminder({ title: 'x', due_date: '2027-12-07', type: 'TREAT' }),
      ).not.toBeNull();
    });

    it.each([
      [{ title: '', due_in_days: 7, type: 'INSPECT' }],
      [{ title: 'x', due_in_days: -1, type: 'INSPECT' }],
      [{ title: 'x', due_in_days: 366, type: 'INSPECT' }],
      [{ title: 'x', due_date: '2026-12-06', type: 'INSPECT' }],
      [{ title: 'x', due_date: '2027-12-08', type: 'INSPECT' }],
      [{ title: 'x', due_date: '14 Dec', type: 'INSPECT' }],
      [{ title: 'x', due_in_days: 7, type: 'HARVEST' }],
      [{ title: 'x'.repeat(121), due_in_days: 7, type: 'INSPECT' }],
      [{ title: 'x', type: 'INSPECT' }],
    ])('drops a bad reminder %o', (args) => {
      expect(reminder(args)).toBeNull();
    });
  });

  it('shortens a long why instead of losing it', () => {
    const card = reminder({
      title: 'Check',
      due_in_days: 3,
      type: 'INSPECT',
      why: 'w'.repeat(400),
    });
    expect(card?.payload).toMatchObject({ why: 'w'.repeat(299) + '…' });
    expect(
      reminder({ title: 'Check', due_in_days: 3, type: 'INSPECT' })?.payload,
    ).toMatchObject({ why: null });
  });

  describe('story entry cards', () => {
    it('keeps a photo only if it came from this chat, else saves the words alone', () => {
      expect(
        parseProposal(
          {
            name: 'propose_story_entry',
            args: {
              type: 'TREATMENT',
              text: 'Painted paste',
              photo_key: 'chat/u1/a.jpg',
            },
          },
          ctx,
        ),
      ).toEqual({
        kind: 'STORY_ENTRY',
        payload: {
          type: 'TREATMENT',
          text: 'Painted paste',
          photo_key: 'chat/u1/a.jpg',
        },
      });
      expect(
        parseProposal(
          {
            name: 'propose_story_entry',
            args: { type: 'NOTE', text: 'x', photo_key: 'chat/u2/b.jpg' },
          },
          ctx,
        ),
      ).toEqual({ kind: 'STORY_ENTRY', payload: { type: 'NOTE', text: 'x' } });
    });

    it('drops an unknown entry type or empty text', () => {
      expect(
        parseProposal(
          { name: 'propose_story_entry', args: { type: 'HARVEST', text: 'x' } },
          ctx,
        ),
      ).toBeNull();
      expect(
        parseProposal(
          { name: 'propose_story_entry', args: { type: 'NOTE', text: ' ' } },
          ctx,
        ),
      ).toBeNull();
    });
  });

  describe('diagnosis cards', () => {
    it('keeps a known issue and severity', () => {
      expect(
        parseProposal(
          {
            name: 'propose_diagnosis',
            args: {
              primary_issue: 'DISEASE',
              severity: 'MEDIUM',
              summary: 'Gummosis',
            },
          },
          ctx,
        ),
      ).toEqual({
        kind: 'DIAGNOSIS',
        payload: {
          primary_issue: 'DISEASE',
          severity: 'MEDIUM',
          summary: 'Gummosis',
        },
      });
    });

    it('drops an unknown issue', () => {
      expect(
        parseProposal(
          {
            name: 'propose_diagnosis',
            args: { primary_issue: 'ROT', severity: 'LOW', summary: 'x' },
          },
          ctx,
        ),
      ).toBeNull();
    });
  });

  it('ignores a tool it does not know', () => {
    expect(parseProposal({ name: 'delete_garden', args: {} }, ctx)).toBeNull();
  });
});
