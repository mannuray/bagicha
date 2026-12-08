import {
  toAiUsage,
  toDeletionQueue,
  toReminderDays,
  type AiCallRow,
} from './admin-operations.view';

// 2026-12-08 12:00 IST.
const NOW = new Date('2026-12-08T06:30:00Z');
const PRICES = { input_per_m: 0.3, output_per_m: 2.5 };

function call(overrides: Partial<AiCallRow> = {}): AiCallRow {
  return {
    feature: 'diagnose',
    input_tokens: 100,
    output_tokens: 20,
    thinking_tokens: 10,
    outcome: 'ok',
    created_at: NOW,
    ...overrides,
  };
}

describe('toAiUsage', () => {
  it('counts a call at 23:45 IST on that IST date', () => {
    // 2026-12-07 23:45 IST is 18:15 UTC the same day; 2026-12-08 00:15 IST is 18:45 UTC on the 7th.
    const view = toAiUsage(
      [
        call({ created_at: new Date('2026-12-07T18:15:00Z') }),
        call({ created_at: new Date('2026-12-07T18:45:00Z') }),
      ],
      NOW,
      null,
    );
    expect(view.days[0].date).toBe('2026-12-08');
    expect(view.days[0].total.calls).toBe(1);
    expect(view.days[1].date).toBe('2026-12-07');
    expect(view.days[1].total.calls).toBe(1);
  });

  it('fills days with no calls with zeros (30 days, newest first)', () => {
    const view = toAiUsage([], NOW, PRICES);
    expect(view.days).toHaveLength(30);
    expect(view.days[0].date).toBe('2026-12-08');
    expect(view.days[29].date).toBe('2026-11-09');
    expect(view.days[5].total).toEqual({
      calls: 0,
      failed: 0,
      input_tokens: 0,
      output_tokens: 0,
      thinking_tokens: 0,
      cost_usd: 0,
    });
    expect(Object.keys(view.days[5].features).sort()).toEqual([
      'ask_ai',
      'diagnose',
      'identify',
      'plant_chat',
    ]);
  });

  it('prices calls when both prices are set', () => {
    const view = toAiUsage(
      [
        call({
          input_tokens: 1_000_000,
          output_tokens: 500_000,
          thinking_tokens: 500_000,
        }),
      ],
      NOW,
      PRICES,
    );
    expect(view.priced).toBe(true);
    expect(view.days[0].total.cost_usd).toBeCloseTo(2.8, 10);
    expect(view.days[0].features.diagnose.cost_usd).toBeCloseTo(2.8, 10);
    expect(view.days[0].features.identify.cost_usd).toBe(0);
  });

  it('leaves cost null when a price is missing', () => {
    const view = toAiUsage([call()], NOW, null);
    expect(view.priced).toBe(false);
    expect(view.days[0].total.cost_usd).toBeNull();
    expect(view.days[0].features.diagnose.cost_usd).toBeNull();
    expect(view.totals.days_30.cost_usd).toBeNull();
  });

  it('adds up today, 7 days and 30 days', () => {
    const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
    const view = toAiUsage(
      [
        call({ created_at: daysAgo(0) }),
        call({
          created_at: daysAgo(0),
          outcome: 'error',
          input_tokens: 0,
          output_tokens: 0,
          thinking_tokens: 0,
        }),
        call({ created_at: daysAgo(6), feature: 'plant_chat' }),
        call({ created_at: daysAgo(7), outcome: 'invalid_response' }),
        call({ created_at: daysAgo(29) }),
        call({ created_at: daysAgo(30) }),
      ],
      NOW,
      PRICES,
    );
    expect(view.totals.today).toMatchObject({
      calls: 2,
      failed: 1,
      input_tokens: 100,
    });
    expect(view.totals.days_7).toMatchObject({
      calls: 3,
      failed: 1,
      input_tokens: 200,
    });
    expect(view.totals.days_30).toMatchObject({
      calls: 5,
      failed: 2,
      input_tokens: 400,
    });
    expect(view.days[6].features.plant_chat.calls).toBe(1);
  });
});

describe('toReminderDays', () => {
  it('counts morning and evening per IST date and shows empty days', () => {
    const days = toReminderDays(
      [
        { ist_date: '2026-12-08', slot: 'MORNING', count: 4 },
        { ist_date: '2026-12-08', slot: 'EVENING', count: 2 },
        { ist_date: '2026-12-06', slot: 'MORNING', count: 1 },
      ],
      NOW,
    );
    expect(days).toHaveLength(30);
    expect(days[0]).toEqual({ date: '2026-12-08', morning: 4, evening: 2 });
    expect(days[1]).toEqual({ date: '2026-12-07', morning: 0, evening: 0 });
    expect(days[2]).toEqual({ date: '2026-12-06', morning: 1, evening: 0 });
  });
});

describe('toDeletionQueue', () => {
  it('gives dates as ISO strings', () => {
    expect(
      toDeletionQueue([
        {
          id: 'u1',
          email: null,
          name: 'Asha',
          deletion_requested_at: null,
          deletion_due_at: new Date('2026-12-20T00:00:00Z'),
        },
      ]),
    ).toEqual([
      {
        id: 'u1',
        email: null,
        name: 'Asha',
        requested_at: null,
        due_at: '2026-12-20T00:00:00.000Z',
      },
    ]);
  });
});
