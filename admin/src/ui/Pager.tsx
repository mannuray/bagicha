import type { PageMeta } from '../lib/api-client';
import { Button } from './Button';

/** "Page 2 of 5" with Previous and Next. */
export function Pager({ meta, onPage }: { meta: PageMeta; onPage: (page: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Button variant="quiet" disabled={!meta.has_previous} onClick={() => onPage(meta.page - 1)}>
        Previous
      </Button>
      <span className="font-body text-sm text-on-surface-variant">
        Page {meta.page} of {Math.max(meta.total_pages, 1)}
      </span>
      <Button variant="quiet" disabled={!meta.has_next} onClick={() => onPage(meta.page + 1)}>
        Next
      </Button>
    </div>
  );
}
