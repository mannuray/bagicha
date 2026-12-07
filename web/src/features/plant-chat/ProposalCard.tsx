import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dayWithWeekday } from '../../lib/format';
import { istDateString } from '../../lib/ist';
import { Button, Icon, TextField } from '../../ui';
import type { Proposal, ReminderEdits } from './schemas';

/** How far ahead a reminder may be set (the server's limit too). */
const REMINDER_MAX_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

const ICONS: Record<Proposal['kind'], string> = {
  REMINDER: 'notifications',
  STORY_ENTRY: 'auto_stories',
  DIAGNOSIS: 'stethoscope',
};

/** The card's headline: what will be saved. */
function headline(p: Proposal): string {
  if (p.kind === 'REMINDER') return p.payload.title;
  if (p.kind === 'STORY_ENTRY') return p.payload.text;
  return p.payload.summary;
}

function ReminderChange({
  card,
  now,
  busy,
  onAdd,
  onCancel,
}: {
  card: Extract<Proposal, { kind: 'REMINDER' }>;
  now: Date;
  busy: boolean;
  onAdd: (edits: ReminderEdits) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(card.payload.title);
  const [date, setDate] = useState(card.payload.due_date);
  const today = istDateString(now);
  const last = istDateString(new Date(now.getTime() + REMINDER_MAX_DAYS * DAY_MS));
  return (
    <div className="flex flex-col gap-2.5">
      <TextField label={t('plantChat.card.title')} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      <TextField label={t('plantChat.card.date')} type="date" min={today} max={last} value={date} onChange={(e) => setDate(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" busy={busy} disabled={!title.trim() || !date} onClick={() => onAdd({ title: title.trim(), due_date: date })}>
          {t('plantChat.card.accept.REMINDER')}
        </Button>
        <Button size="sm" variant="quiet" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </div>
  );
}

/**
 * One suggestion from the AI, showing exactly what would be saved. Nothing is
 * saved until the gardener taps; a decided card shows how it was decided.
 */
export function ProposalCard({
  card,
  readOnly,
  now,
  busy,
  photoUrl,
  onAccept,
  onDismiss,
}: {
  card: Proposal;
  readOnly: boolean;
  now: Date;
  busy: boolean;
  /** A story card's photo, signed for showing (from the chat's turns). */
  photoUrl?: string;
  onAccept: (edits?: ReminderEdits) => void;
  onDismiss: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [changing, setChanging] = useState(false);
  const title = headline(card);
  const pending = card.status === 'PENDING';

  let detail: string | null = null;
  if (card.kind === 'REMINDER') detail = card.payload.why;
  if (card.kind === 'DIAGNOSIS')
    detail = `${t(`scan.issues.${card.payload.primary_issue}`, { defaultValue: card.payload.primary_issue })} · ${t(`scan.levels.${card.payload.severity}`, { defaultValue: card.payload.severity })}`;

  return (
    <article aria-label={title} className="flex flex-col gap-2.5 rounded-2xl bg-surface-container-low p-3">
      <div className="flex gap-2.5">
        <Icon name={ICONS[card.kind]} className="mt-0.5 text-[20px] text-secondary" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="font-label text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">{t(`plantChat.card.kind.${card.kind}`)}</p>
          <p className="font-body text-sm font-medium text-on-surface">{title}</p>
          {card.kind === 'REMINDER' && <p className="font-label text-xs text-on-surface-variant">{dayWithWeekday(card.payload.due_date, i18n.language)}</p>}
          {detail && <p className="font-body text-xs text-on-surface-variant">{detail}</p>}
        </div>
        {photoUrl && <img src={photoUrl} alt={t('plantChat.card.photo')} className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
      </div>

      {!pending ? (
        <p className="flex items-center gap-1.5 font-label text-xs font-bold text-primary">
          <Icon name={card.status === 'ACCEPTED' ? 'check_circle' : 'block'} className="text-[16px]" />
          {card.status === 'ACCEPTED' ? t(`plantChat.card.done.${card.kind}`) : t('plantChat.card.dismissed')}
        </p>
      ) : readOnly ? null : changing && card.kind === 'REMINDER' ? (
        <ReminderChange card={card} now={now} busy={busy} onAdd={(edits) => onAccept(edits)} onCancel={() => setChanging(false)} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" busy={busy} onClick={() => onAccept()}>
            {t(`plantChat.card.accept.${card.kind}`)}
          </Button>
          {card.kind === 'REMINDER' && (
            <Button size="sm" variant="quiet" disabled={busy} onClick={() => setChanging(true)}>
              {t('plantChat.card.change')}
            </Button>
          )}
          <Button size="sm" variant="quiet" disabled={busy} onClick={onDismiss}>
            {t('plantChat.card.no')}
          </Button>
        </div>
      )}
    </article>
  );
}
