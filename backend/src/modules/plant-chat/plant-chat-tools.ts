import {
  DiagnosisIssueType,
  DiagnosisSeverity,
  LogType,
  PlantChatProposalKind,
  TaskType,
} from '@prisma/client';
import type { AiTool, AiToolCall } from '../ai';

const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
/** Reminders can be set from today up to this many days ahead. */
export const REMINDER_MAX_DAYS = 365;

const REMINDER_TYPES = [
  TaskType.INSPECT,
  TaskType.TREAT,
  TaskType.WATER,
  TaskType.FEED,
  TaskType.PRUNE,
  TaskType.OBSERVE,
] as const;
const STORY_TYPES = [LogType.TREATMENT, LogType.NOTE] as const;
const ISSUES = Object.values(DiagnosisIssueType);
const SEVERITIES = Object.values(DiagnosisSeverity);

/** The only things the AI can do: suggest cards. Nothing is saved until the gardener accepts. */
export const PLANT_CHAT_TOOLS: AiTool[] = [
  {
    name: 'propose_reminder',
    description:
      'Suggest a follow-up reminder for this plant. The gardener sees it as a card and decides whether to add it.',
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Short action, max 120 characters',
        },
        due_in_days: { type: 'integer', description: 'Days from today, 0–365' },
        due_date: {
          type: 'string',
          description: 'Or an exact date, YYYY-MM-DD',
        },
        type: { type: 'string', enum: [...REMINDER_TYPES] },
        why: {
          type: 'string',
          description: 'One line on why, max 300 characters',
        },
      },
      required: ['title', 'type'],
    },
  },
  {
    name: 'propose_story_entry',
    description:
      "Suggest saving something the gardener actually did to the plant's story. Shown as a card.",
    parameters: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: [...STORY_TYPES] },
        text: {
          type: 'string',
          description: 'What was done, max 1000 characters',
        },
        photo_key: {
          type: 'string',
          description:
            'Optional: one photo key exactly as listed in the chat, e.g. from "[photos: chat/…]"',
        },
      },
      required: ['type', 'text'],
    },
  },
  {
    name: 'propose_diagnosis',
    description:
      'Suggest recording what is wrong with the plant in its story. Shown as a card.',
    parameters: {
      type: 'object',
      properties: {
        primary_issue: { type: 'string', enum: ISSUES },
        severity: { type: 'string', enum: SEVERITIES },
        summary: {
          type: 'string',
          description: 'One or two lines, max 500 characters',
        },
      },
      required: ['primary_issue', 'severity', 'summary'],
    },
  },
];

export type ReminderPayload = {
  title: string;
  due_date: string;
  type: TaskType;
  why: string | null;
};
export type StoryPayload = {
  type: LogType;
  text: string;
  photo_key?: string;
};
export type DiagnosisPayload = {
  primary_issue: DiagnosisIssueType;
  severity: DiagnosisSeverity;
  summary: string;
};

export type ParsedProposal =
  | { kind: typeof PlantChatProposalKind.REMINDER; payload: ReminderPayload }
  | { kind: typeof PlantChatProposalKind.STORY_ENTRY; payload: StoryPayload }
  | { kind: typeof PlantChatProposalKind.DIAGNOSIS; payload: DiagnosisPayload };

export interface ProposalContext {
  today: Date;
  /** Photo keys the gardener sent in this chat; a story photo must be one of them. */
  chatPhotoKeys: string[];
}

/** The India calendar date of `date`, as YYYY-MM-DD. */
export function istDateKey(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** True when `dateKey` (YYYY-MM-DD) lies from today to REMINDER_MAX_DAYS ahead, India time. */
export function reminderDateInRange(dateKey: string, today: Date): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const day = Date.parse(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(day) || istDateKey(new Date(day)) !== dateKey) return false;
  const start = Date.parse(`${istDateKey(today)}T00:00:00Z`);
  return day >= start && day <= start + REMINDER_MAX_DAYS * DAY_MS;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

/** Free text cut to `max` characters (with an ellipsis), or null when absent or blank. */
function clipped(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}…`;
}

function oneOf<T extends string>(
  value: unknown,
  options: readonly T[],
): T | null {
  return options.includes(value as T) ? (value as T) : null;
}

function reminder(
  args: Record<string, unknown>,
  ctx: ProposalContext,
): ParsedProposal | null {
  const title = text(args.title, 120);
  const type = oneOf(args.type, REMINDER_TYPES);
  let dueDate: string | null = null;
  if (typeof args.due_date === 'string') dueDate = args.due_date;
  else if (Number.isInteger(args.due_in_days)) {
    const start = Date.parse(`${istDateKey(ctx.today)}T00:00:00Z`);
    dueDate = new Date(start + (args.due_in_days as number) * DAY_MS)
      .toISOString()
      .slice(0, 10);
  }
  if (!title || !type || !dueDate || !reminderDateInRange(dueDate, ctx.today))
    return null;
  return {
    kind: PlantChatProposalKind.REMINDER,
    payload: { title, due_date: dueDate, type, why: clipped(args.why, 300) },
  };
}

function story(
  args: Record<string, unknown>,
  ctx: ProposalContext,
): ParsedProposal | null {
  const type = oneOf(args.type, STORY_TYPES);
  const body = text(args.text, 1000);
  if (!type || !body) return null;
  // A photo the gardener didn't send in this chat is dropped; the words still make a card.
  if (
    typeof args.photo_key !== 'string' ||
    !ctx.chatPhotoKeys.includes(args.photo_key)
  ) {
    return {
      kind: PlantChatProposalKind.STORY_ENTRY,
      payload: { type, text: body },
    };
  }
  return {
    kind: PlantChatProposalKind.STORY_ENTRY,
    payload: { type, text: body, photo_key: args.photo_key },
  };
}

function diagnosis(args: Record<string, unknown>): ParsedProposal | null {
  const primary_issue = oneOf(args.primary_issue, ISSUES);
  const severity = oneOf(args.severity, SEVERITIES);
  const summary = text(args.summary, 500);
  if (!primary_issue || !severity || !summary) return null;
  return {
    kind: PlantChatProposalKind.DIAGNOSIS,
    payload: { primary_issue, severity, summary },
  };
}

/** A card from a tool call, or null when the call is unknown or malformed (it is then dropped). */
export function parseProposal(
  call: AiToolCall,
  ctx: ProposalContext,
): ParsedProposal | null {
  switch (call.name) {
    case 'propose_reminder':
      return reminder(call.args, ctx);
    case 'propose_story_entry':
      return story(call.args, ctx);
    case 'propose_diagnosis':
      return diagnosis(call.args);
    default:
      return null;
  }
}
