import { Injectable } from '@nestjs/common';
import {
  DiagnosisSubjectType,
  PlantChatProposalKind,
  PlantChatProposalStatus,
  TaskPriority,
  TaskSource,
} from '@prisma/client';
import {
  NotFoundError,
  UpstreamError,
  ValidationError,
} from '../../common/errors';
import { TransactionRunner } from '../../common/prisma/transaction';
import { Clock } from '../../common/time';
import { DiagnosisPipelineService } from '../diagnosis';
import {
  CycleService,
  JournalService,
  PlantRecordService,
  TaskService,
} from '../plant-ledger';
import { PlantChatAccess } from './plant-chat.access.service';
import {
  reminderDateInRange,
  type DiagnosisPayload,
  type ReminderPayload,
  type StoryPayload,
} from './plant-chat-tools';
import { PlantChatRepository } from './plant-chat.repository';
import { toProposalView } from './plant-chat-view';

export interface ReminderEdits {
  title?: string;
  due_date?: string;
}

/** Turns a card the gardener accepted into the real task, story entry or diagnosis. */
@Injectable()
export class PlantChatProposalsService {
  constructor(
    private readonly chats: PlantChatRepository,
    private readonly access: PlantChatAccess,
    private readonly plants: PlantRecordService,
    private readonly tasks: TaskService,
    private readonly journal: JournalService,
    private readonly cycles: CycleService,
    private readonly diagnoses: DiagnosisPipelineService,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async dismiss(userId: string, chatId: string, proposalId: string) {
    const { proposal } = await this.load(userId, chatId, proposalId);
    await this.chats.claim(
      proposal.id,
      PlantChatProposalStatus.DISMISSED,
      this.clock.now(),
    );
    return toProposalView(await this.chats.proposal(proposal.id));
  }

  /**
   * Claims the card (so a double tap saves once), writes the real record, then
   * stores what it created. If the write fails the card goes back to pending.
   */
  async accept(
    userId: string,
    chatId: string,
    proposalId: string,
    edits: ReminderEdits,
  ) {
    const { chat, proposal } = await this.load(userId, chatId, proposalId);
    const now = this.clock.now();
    const reminder =
      proposal.kind === PlantChatProposalKind.REMINDER
        ? editedReminder(proposal.payload as ReminderPayload, edits, now)
        : null;
    if (proposal.status !== PlantChatProposalStatus.PENDING)
      return toProposalView(proposal);
    await this.plants.assertGrowing(userId, chat.plant_id);
    if (
      !(await this.chats.claim(
        proposal.id,
        PlantChatProposalStatus.ACCEPTED,
        now,
      ))
    ) {
      return toProposalView(await this.chats.proposal(proposal.id));
    }
    try {
      const resultId = reminder
        ? await this.addReminder(
            userId,
            chat.plant_id,
            chat.id,
            proposal.id,
            reminder,
          )
        : proposal.kind === PlantChatProposalKind.STORY_ENTRY
          ? await this.addStoryEntry(
              userId,
              chat.plant_id,
              chat.id,
              proposal.payload as StoryPayload,
            )
          : await this.addDiagnosis(
              userId,
              chat.plant_id,
              proposal.payload as DiagnosisPayload,
            );
      await this.chats.setResult(proposal.id, resultId);
    } catch (err: unknown) {
      await this.chats.release(proposal.id);
      throw err;
    }
    return toProposalView(await this.chats.proposal(proposal.id));
  }

  private async load(userId: string, chatId: string, proposalId: string) {
    await this.access.assertCanUse(userId);
    const chat = await this.chats.findOwned(userId, chatId);
    const proposal = chat?.proposals.find((p) => p.id === proposalId);
    if (!chat || !proposal) {
      throw new NotFoundError(
        'PLANT_CHAT_PROPOSAL_NOT_FOUND',
        'Card not found',
      );
    }
    return { chat, proposal };
  }

  private async addReminder(
    userId: string,
    plantId: string,
    chatId: string,
    proposalId: string,
    r: ReminderPayload,
  ): Promise<string> {
    const [result] = await this.tasks.createTasks(userId, plantId, [
      {
        type: r.type,
        priority: TaskPriority.MEDIUM,
        title: r.title,
        reason: r.why,
        source: TaskSource.AI_CHAT,
        sourceKey: `chat:${proposalId}`,
        metadata: { chat_id: chatId },
        // Noon IST, so the reminder falls on the chosen India day.
        dueDate: new Date(`${r.due_date}T06:30:00Z`),
      },
    ]);
    if (!result?.taskId) {
      throw new UpstreamError(
        'PLANT_CHAT_SAVE_FAILED',
        'The reminder could not be saved',
      );
    }
    return result.taskId;
  }

  /** A plain story entry: no milestones and no automatic follow-up reminder (only cards add reminders). */
  private async addStoryEntry(
    userId: string,
    plantId: string,
    chatId: string,
    s: StoryPayload,
  ): Promise<string> {
    const plant = await this.plants.assertGrowing(userId, plantId);
    const now = this.clock.now();
    return this.transactions.run(async (tx) => {
      const cycle = await this.cycles.cycleForRecorded(userId, plant, now, tx);
      const entry = await this.journal.recordEntry(
        userId,
        plantId,
        {
          type: s.type,
          content: s.text,
          metadata: {
            chat_id: chatId,
            ...(s.photo_key ? { photo_key: s.photo_key } : {}),
          },
          eventAt: now,
          recordedAt: now,
          plantCycleId: cycle?.id ?? null,
        },
        tx,
      );
      return entry.id;
    });
  }

  /** Saved like a Scan diagnosis, but with no follow-up tasks. */
  private async addDiagnosis(
    userId: string,
    plantId: string,
    d: DiagnosisPayload,
  ): Promise<string> {
    const result = await this.diagnoses.finalize(userId, {
      subject_type: DiagnosisSubjectType.TREE,
      subject_id: plantId,
      primary_issue: d.primary_issue,
      severity: d.severity,
      reasoning_summary: d.summary,
      recommended_actions: [],
      needs_follow_up: false,
    });
    return result.outcome_id;
  }
}

function editedReminder(
  card: ReminderPayload,
  edits: ReminderEdits,
  now: Date,
): ReminderPayload {
  const title = edits.title?.trim() || card.title;
  const due_date = edits.due_date ?? card.due_date;
  if (!reminderDateInRange(due_date, now)) {
    throw new ValidationError(
      'PLANT_CHAT_DATE_OUT_OF_RANGE',
      'Pick a date from today up to a year ahead',
    );
  }
  return { ...card, title, due_date };
}
