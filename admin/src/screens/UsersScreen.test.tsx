import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, ok, page, server } from '../test/msw';
import { ROW } from '../test/fixtures';
import { renderApp } from '../test/render';

/** Answers the list with `rows` and remembers each query string. */
function listReturns(rows: unknown[], total = rows.length) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(`${API}/admin/users`, ({ request }) => {
      const params = new URL(request.url).searchParams;
      queries.push(params);
      return ok(rows, page(total, Number(params.get('page') ?? 1)));
    }),
  );
  return queries;
}

describe('gardeners list', () => {
  it('shows each gardener as a row', async () => {
    listReturns([ROW, { ...ROW, id: '2', name: 'Sita', email: 'sita@example.test', plant_chat: false, last_seen_at: new Date().toISOString() }]);
    renderApp('/users');
    const row = (await screen.findByText('Mali Ram')).closest('tr')!;
    expect(within(row).getByText('mali@example.test')).toBeInTheDocument();
    expect(within(row).getByText('Patna')).toBeInTheDocument();
    expect(within(row).getByText('2 Nov 2026')).toBeInTheDocument();
    expect(within(row).getByText('never')).toBeInTheDocument();
    expect(within(row).getByText('Chat on')).toBeInTheDocument();
    const sita = screen.getByText('Sita').closest('tr')!;
    expect(within(sita).getByText('today')).toBeInTheDocument();
    expect(within(sita).getByText('Chat off')).toBeInTheDocument();
  });

  it('searches as you type, from the first page', async () => {
    const queries = listReturns([ROW], 45);
    renderApp('/users');
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(queries.at(-1)?.get('page')).toBe('2'));
    await userEvent.type(screen.getByLabelText('Search by email or name'), 'mali');
    await waitFor(() => expect(queries.at(-1)?.get('q')).toBe('mali'));
    expect(queries.at(-1)?.get('page')).toBe('1');
    expect(queries.some((q) => q.get('q') === 'm')).toBe(false);
  });

  it('pages through the list', async () => {
    const queries = listReturns([ROW], 45);
    renderApp('/users');
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    expect(queries.at(-1)?.get('page')).toBe('2');
  });

  it('says when nobody matches', async () => {
    listReturns([]);
    renderApp('/users');
    expect(await screen.findByText('No gardeners match')).toBeInTheDocument();
  });

  it('shows an old account with no email or name', async () => {
    listReturns([{ ...ROW, email: null, name: null, district: null }]);
    renderApp('/users');
    expect(await screen.findByText('No name')).toBeInTheDocument();
    expect(screen.getByText('No email')).toBeInTheDocument();
  });

  it('opens a gardener from their row', async () => {
    listReturns([ROW]);
    renderApp('/users');
    expect(await screen.findByRole('link', { name: 'Mali Ram' })).toHaveAttribute('href', `/users/${ROW.id}`);
  });

  it('opens a gardener with the View button on their row', async () => {
    listReturns([ROW]);
    renderApp('/users');
    expect(await screen.findByRole('link', { name: 'View Mali Ram' })).toHaveAttribute('href', `/users/${ROW.id}`);
  });
});
