import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, ok, server } from '../test/msw';
import { renderApp } from '../test/render';

const usage = (calls: number, cost: number | null, failed = 0) => ({
  calls,
  failed,
  input_tokens: calls * 1000,
  output_tokens: calls * 100,
  thinking_tokens: calls * 50,
  cost_usd: cost,
});

function aiBody(priced: boolean) {
  const c = (n: number) => (priced ? n : null);
  const zero = usage(0, c(0));
  return {
    priced,
    totals: { today: usage(5, c(2.8), 1), days_7: usage(12, c(4.1)), days_30: usage(40, c(9.25)) },
    days: [
      {
        date: '2026-12-08',
        total: usage(5, c(2.8), 1),
        features: { diagnose: usage(2, c(1)), identify: usage(1, c(0.5)), ask_ai: usage(0, c(0)), plant_chat: usage(2, c(1.3)) },
      },
      { date: '2026-12-07', total: zero, features: { diagnose: zero, identify: zero, ask_ai: zero, plant_chat: zero } },
    ],
  };
}

const REMINDERS = {
  days: [
    { date: '2026-12-08', morning: 4, evening: 2 },
    { date: '2026-12-07', morning: 0, evening: 0 },
  ],
};

const DELETIONS = [
  { id: 'u-1', email: 'asha@example.test', name: 'Asha', requested_at: '2026-11-20T00:00:00.000Z', due_at: '2026-12-20T00:00:00.000Z' },
];

function serve({ priced = true, deletions = DELETIONS }: { priced?: boolean; deletions?: typeof DELETIONS } = {}) {
  server.use(
    http.get(`${API}/admin/operations/ai`, () => ok(aiBody(priced))),
    http.get(`${API}/admin/operations/reminders`, () => ok(REMINDERS)),
    http.get(`${API}/admin/operations/deletions`, () => ok(deletions)),
  );
}

describe('operations', () => {
  it('is in the side menu', async () => {
    serve();
    renderApp('/operations');
    const nav = await screen.findByRole('navigation', { name: 'Sections' });
    expect(within(nav).getByRole('link', { name: /Operations/ })).toHaveAttribute('href', '/operations');
  });

  it('shows AI totals and cost per day', async () => {
    serve();
    renderApp('/operations');
    const today = await screen.findByRole('group', { name: 'Today' });
    expect(within(today).getByText('5 calls')).toBeInTheDocument();
    expect(within(today).getByText('$2.80')).toBeInTheDocument();
    expect(within(today).getByText('1 failed')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: '7 days' })).getByText('12 calls')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: '30 days' })).getByText('$9.25')).toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'AI use per day' });
    for (const label of ['Scan', 'Identify', 'Ask AI', 'Chat']) {
      expect(within(table).getByRole('columnheader', { name: label })).toBeInTheDocument();
    }
    const row = within(table).getByRole('row', { name: /8 Dec 2026/ });
    expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual(['8 Dec 2026', '2', '1', '0', '2', '1', '5,750', '$2.80']);
    expect(screen.getByText(/today's prices/)).toBeInTheDocument();
  });

  it('shows tokens only when prices are not set', async () => {
    serve({ priced: false });
    renderApp('/operations');
    const today = await screen.findByRole('group', { name: 'Today' });
    expect(within(today).queryByText(/\$/)).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Cost' })).not.toBeInTheDocument();
    expect(screen.getByText(/Prices aren't set/)).toBeInTheDocument();
  });

  it('shows the cost of each feature over 30 days', async () => {
    serve();
    renderApp('/operations');
    const table = await screen.findByRole('table', { name: 'AI use by feature, 30 days' });
    const chat = within(table).getByRole('row', { name: /Chat/ });
    expect(within(chat).getAllByRole('cell').map((c) => c.textContent)).toEqual(['Chat', '2', '0', '2,300', '$1.30']);
  });

  it('shows feature tokens without cost when prices are not set', async () => {
    serve({ priced: false });
    renderApp('/operations');
    const table = await screen.findByRole('table', { name: 'AI use by feature, 30 days' });
    const scan = within(table).getByRole('row', { name: /Scan/ });
    expect(within(scan).getAllByRole('cell').map((c) => c.textContent)).toEqual(['Scan', '2', '0', '2,300']);
  });

  it('shows reminder runs per day, with empty days', async () => {
    serve();
    renderApp('/operations');
    const table = await screen.findByRole('table', { name: 'Reminder runs per day' });
    expect(screen.getByText(/whether or not they had anything due/)).toBeInTheDocument();
    const empty = within(table).getByRole('row', { name: /7 Dec 2026/ });
    expect(within(empty).getAllByRole('cell').map((c) => c.textContent)).toEqual(['7 Dec 2026', '0', '0']);
    const today = within(table).getByRole('row', { name: /8 Dec 2026/ });
    expect(within(today).getAllByRole('cell').map((c) => c.textContent)).toEqual(['8 Dec 2026', '4', '2']);
  });

  it('lists accounts waiting to be erased', async () => {
    serve();
    renderApp('/operations');
    const table = await screen.findByRole('table', { name: 'Waiting to be erased' });
    const row = within(table).getByRole('row', { name: /asha@example.test/ });
    expect(within(row).getByText('20 Dec 2026')).toBeInTheDocument();
    expect(within(row).getByText('20 Nov 2026')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'View asha@example.test' })).toHaveAttribute('href', '/users/u-1');
  });

  it('says when nobody is waiting', async () => {
    serve({ deletions: [] });
    renderApp('/operations');
    expect(await screen.findByText('Nobody is waiting to be erased')).toBeInTheDocument();
  });
});
