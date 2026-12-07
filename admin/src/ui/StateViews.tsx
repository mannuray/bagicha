import { Button } from './Button';

export function Loading() {
  return <p className="py-10 text-center font-body text-sm text-on-surface-variant">Loading…</p>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
      <p className="font-body text-sm text-on-surface">{message}</p>
      {onRetry && (
        <Button variant="quiet" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
