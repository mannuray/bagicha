import type { AiCallLog } from './ai-call-log';
import { AiCallPruneService } from './ai-call-prune';

describe('AiCallPruneService', () => {
  it('deletes records older than 180 days', async () => {
    const log = {
      record: jest.fn(),
      deleteBefore: jest.fn().mockResolvedValue(7),
    } as unknown as jest.Mocked<AiCallLog>;

    const result = await new AiCallPruneService(log).run(
      new Date('2026-12-08T00:00:00Z'),
    );

    expect(log.deleteBefore).toHaveBeenCalledWith(
      new Date('2026-06-11T00:00:00Z'),
    );
    expect(result).toEqual({ deleted: 7 });
  });
});
