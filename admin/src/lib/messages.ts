import { ApiError } from './errors';

/** Words for a failed request, for the person at the console. */
export function messageFor(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'NETWORK_ERROR') return 'Could not reach the server. Check the connection and try again.';
    if (err.status === 429) return 'Too many tries. Wait 15 minutes and try again.';
    if (err.status === 404) return 'Not found.';
  }
  return 'Something went wrong. Try again.';
}
