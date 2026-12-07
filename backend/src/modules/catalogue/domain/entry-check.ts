import type { z } from 'zod';
import type { CatalogueStatus } from './types';

/** One catalogue row, checked on its own: its value when it passes, else what is wrong. */
export interface CheckedEntry<T> {
  key: string;
  status: CatalogueStatus;
  value: T | null;
  problems: string[];
}

const STATUSES: readonly string[] = ['DRAFT', 'APPROVED', 'RETIRED'];

/**
 * Checks each row against its schema separately, so one bad draft doesn't
 * hide the rest. Cross-row rules stay in `validateSeed`, which guards a push.
 */
export function checkEntries<T>(
  rows: readonly unknown[],
  schema: z.ZodType<T>,
  keyOf: (row: Record<string, unknown>) => string,
): CheckedEntry<T>[] {
  return rows.map((raw) => {
    const row = (raw ?? {}) as Record<string, unknown>;
    const status = (
      STATUSES.includes(String(row.status)) ? row.status : 'DRAFT'
    ) as CatalogueStatus;
    const parsed = schema.safeParse(row);
    return parsed.success
      ? { key: keyOf(row), status, value: parsed.data, problems: [] }
      : {
          key: keyOf(row),
          status,
          value: null,
          problems: parsed.error.issues.map(
            (issue) => `${issue.path.join('.') || '(entry)'}: ${issue.message}`,
          ),
        };
  });
}
