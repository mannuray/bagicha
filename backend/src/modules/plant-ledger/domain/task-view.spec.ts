import { buildTaskSourceSummary, mapTaskView } from './task-view';

describe('buildTaskSourceSummary', () => {
  it('an old season-pack reminder never repeats the retired generic phase', () => {
    expect(
      buildTaskSourceSummary({
        source: 'SEASONAL_PACK',
        seasonal_pack: {
          current_phase: 'seasonal_growth_window',
          upcoming_phase: 'productive_phase',
        },
      }),
    ).toBe('From the old general season tips; it clears at the next refresh.');
  });
});

describe('mapTaskView chat link', () => {
  const base = {
    id: 't1',
    type: 'INSPECT' as const,
    title: 'Check the wound',
    category: null,
    priority: 'MEDIUM' as const,
    status: 'PENDING' as const,
    reason: null,
    due_date: new Date('2026-12-14'),
    completed_at: null,
    plant_cycle_id: null,
  };

  it('links a reminder made in a plant chat back to that chat', () => {
    expect(
      mapTaskView({ ...base, source: 'AI_CHAT', metadata: { chat_id: 'c1' } })
        .chat_id,
    ).toBe('c1');
  });

  it('has no chat link for any other reminder', () => {
    expect(
      mapTaskView({ ...base, source: 'MANUAL', metadata: { chat_id: 'c1' } })
        .chat_id,
    ).toBeNull();
    expect(mapTaskView({ ...base, source: 'AI_CHAT' }).chat_id).toBeNull();
  });
});
