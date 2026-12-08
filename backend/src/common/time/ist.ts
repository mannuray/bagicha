const IST_PARTS = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: 'numeric',
});

function istPart(date: Date, type: 'year' | 'month'): number {
  const part = IST_PARTS.formatToParts(date).find((p) => p.type === type);
  return Number(part?.value);
}

/** Calendar month (1–12) of `date` as seen in India. */
export function istMonth(date: Date): number {
  return istPart(date, 'month');
}

/** Calendar year of `date` as seen in India. */
export function istYear(date: Date): number {
  return istPart(date, 'year');
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** India has no daylight saving: always UTC+05:30. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The instant the India calendar day containing `date` began. */
export function istDayStart(date: Date): Date {
  const shifted = date.getTime() + IST_OFFSET_MS;
  return new Date(shifted - (shifted % DAY_MS) - IST_OFFSET_MS);
}

/** The India calendar date of `date`, as YYYY-MM-DD. */
export function istDateKey(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The next India midnight after `date`. */
export function nextIstMidnight(date: Date): Date {
  return new Date(istDayStart(date).getTime() + DAY_MS);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Calendar months in UTC (day-of-month overflow rolls forward, like Date#setMonth). */
export function addMonths(date: Date, months: number): Date {
  const next = new Date(date.getTime());
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}
