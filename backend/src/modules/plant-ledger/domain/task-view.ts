import {
  savedCareTexts,
  savedName,
  savedTitle,
  type CareTexter,
  type PlantNamer,
  type TaskTitler,
} from '../services/plant-names.service';
import {
  Prisma,
  TaskCategory,
  TaskPriority,
  TaskSource,
  TaskStatus,
  TaskType,
} from '@prisma/client';

export function buildTaskSourceSummary(task: {
  source: string;
  metadata?: Prisma.JsonValue | null;
  seasonal_pack?: {
    current_phase: string | null;
    upcoming_phase: string | null;
  } | null;
  personalized_overlay?: {
    reasoning_summary: string | null;
    adjusted_phase: string | null;
  } | null;
}): string | null {
  if (task.source === 'MANUAL') {
    const metadata = task.metadata as
      | Record<string, unknown>
      | null
      | undefined;
    const originType =
      typeof metadata?.origin_log_type === 'string'
        ? metadata.origin_log_type
        : null;
    const originContent =
      typeof metadata?.origin_log_content === 'string'
        ? metadata.origin_log_content
        : null;
    if (originType && originContent) {
      return `Created from ${originType.toLowerCase().replace(/_/g, ' ')} log: ${originContent}`;
    }
    if (originType) {
      return `Created from ${originType.toLowerCase().replace(/_/g, ' ')} follow-up.`;
    }
    return 'Created from a plant log follow-up.';
  }

  if (task.source === 'PERSONALIZED_OVERLAY') {
    return (
      task.personalized_overlay?.reasoning_summary ??
      (task.personalized_overlay?.adjusted_phase
        ? `Personalized guidance for ${task.personalized_overlay.adjusted_phase.replace(/_/g, ' ')}.`
        : 'Personalized plant guidance.')
    );
  }

  if (task.source === 'FLOWER_CARE') {
    return 'Seasonal care for this flower, from its usual care calendar.';
  }

  // Season packs were retired in stage 4; any left are cancelled at the tree's
  // next refresh, so never repeat their generic phase.
  if (task.source === 'SEASONAL_PACK')
    return 'From the old general season tips; it clears at the next refresh.';

  return null;
}

export function mapTaskView(
  task: {
    id: string;
    type: TaskType;
    title: string | null;
    category: TaskCategory | null;
    priority: TaskPriority;
    status: TaskStatus;
    source: TaskSource;
    source_key?: string | null;
    reason: string | null;
    due_date: Date;
    completed_at: Date | null;
    plant_cycle_id: string | null;
    plant_cycle?: { cycle_year: number } | null;
    plant?: {
      id: string;
      name: string;
      record_kind: string;
      crop_id?: string | null;
      species_family?: string | null;
    } | null;
    seasonal_pack?: {
      current_phase: string | null;
      upcoming_phase: string | null;
    } | null;
    personalized_overlay?: {
      reasoning_summary: string | null;
      adjusted_phase: string | null;
    } | null;
    metadata?: Prisma.JsonValue | null;
  },
  displayName: PlantNamer = savedName,
  titleOf: TaskTitler = savedTitle,
  careTextOf: CareTexter = savedCareTexts,
) {
  // A tree-care reminder in Hindi reads from its care item; the rest as saved.
  const hi = careTextOf(task);
  const how = careHowOf(task);
  return {
    id: task.id,
    type: task.type,
    title: hi?.title ?? titleOf(task),
    category: task.category,
    priority: task.priority,
    status: task.status,
    source: task.source,
    reason: hi?.why ?? task.reason,
    due_date: task.due_date,
    completed_at: task.completed_at,
    plant_id: task.plant?.id ?? null,
    tree_name: task.plant ? displayName(task.plant) : null,
    record_kind: task.plant?.record_kind ?? null,
    plant_cycle_id: task.plant_cycle_id,
    cycle_year: task.plant_cycle?.cycle_year ?? null,
    source_summary: hi?.summary ?? buildTaskSourceSummary(task),
    chat_id: chatIdOf(task),
    care_how:
      how && hi
        ? {
            ...how,
            organic: hi.organic ?? how.organic,
            chemical: hi.chemical ?? how.chemical,
            why: hi.why ?? how.why,
          }
        : how,
  };
}

/** How to do a tree-care reminder: organic first, the alternative, why, the dose for this tree. */
export interface CareHow {
  organic: string;
  chemical: string | null;
  why: string;
  amount: string | null;
  window_end: string | null;
}

function careHowOf(task: {
  source: TaskSource;
  metadata?: Prisma.JsonValue | null;
}): CareHow | null {
  if (task.source !== TaskSource.TREE_CARE) return null;
  const m = (task.metadata ?? {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v : null);
  // An empty organic line is valid: a fertiliser-only feed has no organic way.
  const organic = text(m.organic);
  if (organic === null) return null;
  return {
    organic,
    chemical: text(m.chemical),
    why: text(m.why) ?? '',
    amount: text(m.amount),
    window_end: text(m.window_end),
  };
}

/** The plant chat a reminder came from (only reminders the gardener accepted from a chat). */
function chatIdOf(task: {
  source: TaskSource;
  metadata?: Prisma.JsonValue | null;
}): string | null {
  if (task.source !== TaskSource.AI_CHAT) return null;
  const m = (task.metadata ?? {}) as Record<string, unknown>;
  return typeof m.chat_id === 'string' ? m.chat_id : null;
}
