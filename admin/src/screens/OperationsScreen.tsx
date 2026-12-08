import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useApi } from '../lib/api-client';
import { formatDate } from '../lib/format';
import { messageFor } from '../lib/messages';
import { AI_FEATURES, aiUsageSchema, deletionQueueSchema, reminderDaysSchema, type Usage } from '../lib/operations-schemas';
import { queryKeys } from '../lib/queries';
import { ErrorState, Loading, ViewLink } from '../ui';
import { Block } from './plants/entries/parts';
import { CELL, Table } from './plants/reference-parts';

const FEATURE_LABELS = { diagnose: 'Scan', identify: 'Identify', ask_ai: 'Ask AI', plant_chat: 'Chat' } as const;
const numbers = new Intl.NumberFormat('en-IN');
const ROW = 'border-t border-outline-variant/30';

/** "8 Dec 2026" for an IST date key. */
const dayLabel = (date: string) => formatDate(`${date}T00:00:00+05:30`);
const tokens = (u: Usage) => numbers.format(u.input_tokens + u.output_tokens + u.thinking_tokens);
const cost = (usd: number) => (usd > 0 && usd < 0.01 ? '<$0.01' : `$${usd.toFixed(2)}`);

/** One feature's use, added up over every day shown. */
function featureTotal(days: Array<{ features: Record<(typeof AI_FEATURES)[number], Usage> }>, feature: (typeof AI_FEATURES)[number]): Usage {
  const sum: Usage = { calls: 0, failed: 0, input_tokens: 0, output_tokens: 0, thinking_tokens: 0, cost_usd: null };
  for (const day of days) {
    const u = day.features[feature];
    sum.calls += u.calls;
    sum.failed += u.failed;
    sum.input_tokens += u.input_tokens;
    sum.output_tokens += u.output_tokens;
    sum.thinking_tokens += u.thinking_tokens;
    if (u.cost_usd !== null) sum.cost_usd = (sum.cost_usd ?? 0) + u.cost_usd;
  }
  return sum;
}

function UsageTile({ label, usage }: { label: string; usage: Usage }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1 rounded-2xl bg-primary-fixed/60 px-4 py-3">
      <span className="font-label text-xs font-bold uppercase tracking-wider text-on-surface-variant">{label}</span>
      <span className="font-headline text-xl font-bold text-primary">{`${numbers.format(usage.calls)} calls`}</span>
      {usage.cost_usd !== null && <span className="font-headline text-lg font-bold text-on-surface">{cost(usage.cost_usd)}</span>}
      <span className="font-label text-xs text-on-surface-variant">{`${tokens(usage)} tokens`}</span>
      {usage.failed > 0 && <span className="font-label text-xs font-bold text-error">{`${usage.failed} failed`}</span>}
    </div>
  );
}

/** A card that loads its own data and shows it once it's there. */
function Section<T>({ title, query, children }: { title: string; query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  return (
    <Block title={title}>
      {query.isPending && <Loading />}
      {query.isError && <ErrorState message={messageFor(query.error)} onRetry={() => void query.refetch()} />}
      {query.isSuccess && children(query.data)}
    </Block>
  );
}

/** What runs behind the app: AI use and cost, reminders sent, accounts waiting to be erased. */
export function OperationsScreen() {
  const api = useApi();
  const ai = useQuery({ queryKey: queryKeys.operationsAi, queryFn: () => api.get('/admin/operations/ai', aiUsageSchema) });
  const reminders = useQuery({
    queryKey: queryKeys.operationsReminders,
    queryFn: () => api.get('/admin/operations/reminders', reminderDaysSchema),
  });
  const deletions = useQuery({
    queryKey: queryKeys.operationsDeletions,
    queryFn: () => api.get('/admin/operations/deletions', deletionQueueSchema),
  });

  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-headline text-2xl font-bold text-primary">Operations</h1>

      <Section title="AI use" query={ai}>
        {(d) => (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <UsageTile label="Today" usage={d.totals.today} />
              <UsageTile label="7 days" usage={d.totals.days_7} />
              <UsageTile label="30 days" usage={d.totals.days_30} />
            </div>
            <p className="font-body text-sm text-on-surface-variant">
              {d.priced
                ? "Cost is an estimate at today's prices, for every day shown. Failed calls are errors and unusable answers."
                : "Prices aren't set, so only tokens are shown. Set GEMINI_PRICE_INPUT_PER_M and GEMINI_PRICE_OUTPUT_PER_M (US dollars per million tokens) on Render to see cost."}
            </p>
            <Table label="AI use by feature, 30 days" columns={['Feature', 'Calls', 'Failed', 'Tokens', ...(d.priced ? ['Cost'] : [])]}>
              {AI_FEATURES.map((f) => {
                const u = featureTotal(d.days, f);
                return (
                  <tr key={f} className={ROW}>
                    <td className={CELL}>{FEATURE_LABELS[f]}</td>
                    <td className={CELL}>{numbers.format(u.calls)}</td>
                    <td className={CELL}>{u.failed}</td>
                    <td className={CELL}>{tokens(u)}</td>
                    {d.priced && <td className={CELL}>{cost(u.cost_usd ?? 0)}</td>}
                  </tr>
                );
              })}
            </Table>
            <Table
              label="AI use per day"
              columns={['Date', ...AI_FEATURES.map((f) => FEATURE_LABELS[f]), 'Failed', 'Tokens', ...(d.priced ? ['Cost'] : [])]}
            >
              {d.days.map((day) => (
                <tr key={day.date} className={ROW}>
                  <td className={CELL}>{dayLabel(day.date)}</td>
                  {AI_FEATURES.map((f) => (
                    <td key={f} className={CELL}>
                      {day.features[f].calls}
                    </td>
                  ))}
                  <td className={CELL}>{day.total.failed}</td>
                  <td className={CELL}>{tokens(day.total)}</td>
                  {d.priced && <td className={CELL}>{day.total.cost_usd === null ? '—' : cost(day.total.cost_usd)}</td>}
                </tr>
              ))}
            </Table>
          </>
        )}
      </Section>

      <Section title="Reminder runs" query={reminders}>
        {(d) => (
          <>
          <p className="font-body text-sm text-on-surface-variant">
            Gardeners each morning and evening run handled, whether or not they had anything due. A day at zero means the run didn't happen.
          </p>
          <Table label="Reminder runs per day" columns={['Date', 'Morning', 'Evening']}>
            {d.days.map((day) => (
              <tr key={day.date} className={ROW}>
                <td className={CELL}>{dayLabel(day.date)}</td>
                <td className={CELL}>{day.morning}</td>
                <td className={CELL}>{day.evening}</td>
              </tr>
            ))}
          </Table>
          </>
        )}
      </Section>

      <Section title="Waiting to be erased" query={deletions}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="font-body text-sm text-on-surface-variant">Nobody is waiting to be erased</p>
          ) : (
            <Table label="Waiting to be erased" columns={['Email', 'Name', 'Asked on', 'Erased on']} viewable>
              {rows.map((r) => (
                <tr key={r.id} className={ROW}>
                  <td className={CELL}>{r.email ?? '—'}</td>
                  <td className={CELL}>{r.name ?? '—'}</td>
                  <td className={CELL}>{r.requested_at ? formatDate(r.requested_at) : '—'}</td>
                  <td className={CELL}>{formatDate(r.due_at)}</td>
                  <td className={CELL}>
                    <ViewLink to={`/users/${r.id}`} name={r.email ?? r.name ?? 'gardener'} />
                  </td>
                </tr>
              ))}
            </Table>
          )
        }
      </Section>
    </section>
  );
}
