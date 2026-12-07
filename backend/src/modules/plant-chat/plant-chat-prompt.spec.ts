import type { PlantAiContext } from '../plant-ledger';
import { buildPlantChatSystem } from './plant-chat-prompt';

const context = {
  plant: {
    id: 'p1',
    name: 'Orange',
    species_family: 'citrus',
    species: 'Mandarin',
    variety: 'Nagpur',
    lifecycle_stage: 'BEARING',
    health_status: 'STRESSED',
  },
  location: { district: 'Nagpur', latitude: 21.1458, longitude: 79.0882 },
  seasonal_state: null,
  recent_cycles: [],
  recent_logs: [],
  recent_diagnoses: [],
  open_tasks: [
    {
      title: 'Water deeply',
      type: 'WATER',
      status: 'PENDING',
      due_date: new Date('2026-12-09'),
    },
  ],
} as unknown as PlantAiContext;

describe('plant chat rules for the AI', () => {
  const system = buildPlantChatSystem(
    context,
    new Date('2026-12-07T04:30:00Z'),
  );

  it('names the plant, its district and today', () => {
    expect(system).toContain('Orange');
    expect(system).toContain('Mandarin');
    expect(system).toContain('Nagpur');
    expect(system).toContain('2026-12-07');
    expect(system).toContain('Water deeply');
  });

  it('carries the safety and language rules', () => {
    expect(system).toMatch(/check the label/i);
    expect(system).toMatch(/same language/i);
    expect(system).toMatch(/waiting period|days to wait/i);
    expect(system).toMatch(/propose_reminder/);
  });

  it('never sends the gardener’s coordinates', () => {
    expect(system).not.toContain('21.1458');
    expect(system).not.toContain('79.0882');
  });
});
