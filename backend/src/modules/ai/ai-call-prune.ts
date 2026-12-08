import {
  InjectQueue,
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { logJobFailure } from '../../common/redis/job-failure';
import { addDays } from '../../common/time';
import { AiCallLog } from './ai-call-log';

export const AI_CALL_PRUNE_QUEUE = 'ai-call-prune';
/** How long a call record is kept. */
const KEEP_DAYS = 180;
/** Night-time IST, after the 03:30 erasure run. */
export const AI_CALL_PRUNE_SCHEDULE = {
  pattern: '15 4 * * *',
  tz: 'Asia/Kolkata',
} as const;
const SCHEDULER_ID = 'ai-call-prune-daily';

/** Deletes AI call records older than 180 days. */
@Injectable()
export class AiCallPruneService {
  constructor(private readonly log: AiCallLog) {}

  async run(now: Date = new Date()): Promise<{ deleted: number }> {
    const deleted = await this.log.deleteBefore(addDays(now, -KEEP_DAYS));
    return { deleted };
  }
}

/** Upserts the daily schedule under a fixed id: one run a day across instances and deploys. */
@Injectable()
export class AiCallPruneSchedule implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(AI_CALL_PRUNE_QUEUE) private readonly queue: Queue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      SCHEDULER_ID,
      { ...AI_CALL_PRUNE_SCHEDULE },
      { name: 'run' },
    );
  }
}

@Processor(AI_CALL_PRUNE_QUEUE)
export class AiCallPruneProcessor extends WorkerHost {
  constructor(
    private readonly prune: AiCallPruneService,
    @InjectPinoLogger(AiCallPruneProcessor.name)
    private readonly logger: PinoLogger,
  ) {
    super();
  }

  process(): Promise<{ deleted: number }> {
    return this.prune.run();
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, err: Error): void {
    logJobFailure(this.logger, job, err);
  }
}
