import { cx } from './cx';

const LOOK = {
  DRAFT: { word: 'Draft', style: 'bg-tertiary-container text-on-tertiary-container' },
  APPROVED: { word: 'Approved', style: 'bg-primary-container text-on-primary-container' },
  RETIRED: { word: 'Retired', style: 'bg-surface-container-high text-on-surface-variant' },
} as const;

export function StatusBadge({ status }: { status: keyof typeof LOOK }) {
  const { word, style } = LOOK[status];
  return <span className={cx('rounded-full px-2.5 py-0.5 font-label text-xs font-bold', style)}>{word}</span>;
}
