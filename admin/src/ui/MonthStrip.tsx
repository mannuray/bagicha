import { MONTHS } from '../lib/words';
import { cx } from './cx';

/** Whether 1-based `month` falls in [from, to], which may wrap the year end. */
function inWindow(month: number, [from, to]: readonly [number, number]): boolean {
  return from <= to ? month >= from && month <= to : month >= from || month <= to;
}

/** Twelve months, Jan to Dec, with the months inside any window marked. */
export function MonthStrip({ label, windows, word }: { label: string; windows: ReadonlyArray<readonly [number, number]>; word: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 font-label text-xs font-bold text-on-surface-variant">{label}</span>
      <div className="grid flex-1 grid-cols-12 gap-0.5">
        {MONTHS.map((name, i) => {
          const on = windows.some((w) => inWindow(i + 1, w));
          return (
            <span
              key={name}
              aria-label={`${name}: ${on ? word : '—'}`}
              className={cx(
                'rounded-md py-2 text-center font-label text-[10px] md:text-xs',
                on ? 'bg-primary font-bold text-on-primary' : 'bg-surface-container text-on-surface-variant',
              )}
            >
              <span className="md:hidden">{name[0]}</span>
              <span className="hidden md:inline">{name}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
