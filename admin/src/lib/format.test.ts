import { describe, expect, it } from 'vitest';
import { formatAgo, formatDate, formatDateTime } from './format';

const now = new Date('2026-12-07T10:00:00Z');

describe('dates for the console', () => {
  it('writes a date as day month year', () => {
    expect(formatDate('2026-12-07T10:00:00Z')).toBe('7 Dec 2026');
  });

  it('says how long ago in plain words', () => {
    expect(formatAgo(null, now)).toBe('never');
    expect(formatAgo('2026-12-07T08:00:00Z', now)).toBe('today');
    expect(formatAgo('2026-12-06T09:00:00Z', now)).toBe('yesterday');
    expect(formatAgo('2026-12-04T10:00:00Z', now)).toBe('3 days ago');
    expect(formatAgo('2026-10-01T10:00:00Z', now)).toBe('1 Oct 2026');
  });

  it('writes a moment as date and India time', () => {
    expect(formatDateTime('2026-12-07T10:00:00Z')).toBe('7 Dec 2026, 3:30 pm');
  });
});
