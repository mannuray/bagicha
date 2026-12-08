import { Link } from 'react-router';

/** A row's "View" button: a link styled as a small button, named for the row it opens. */
export function ViewLink({ to, name }: { to: string; name: string }) {
  return (
    <Link
      to={to}
      aria-label={`View ${name}`}
      className="inline-flex items-center rounded-full bg-surface-container px-4 py-1.5 font-label text-xs font-bold text-on-surface hover:bg-surface-container-high"
    >
      View
    </Link>
  );
}
