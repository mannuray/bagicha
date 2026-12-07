const DAY = 86_400_000;
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

/** "7 Dec 2026", in India time. */
export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** "never", "today", "yesterday", "3 days ago", then the date after a month. India calendar days. */
export function formatAgo(iso: string | null, now: Date): string {
  if (!iso) return 'never';
  const then = new Date(iso);
  const days = Math.round((Date.parse(dayKey.format(now)) - Date.parse(dayKey.format(then))) / DAY);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 31) return `${days} days ago`;
  return formatDate(iso);
}
