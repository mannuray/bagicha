import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, ok, page, server } from '../test/msw';
import { ROW } from '../test/fixtures';
import { renderApp } from '../test/render';

const CHAT_ON = {
  id: 'e3',
  at: '2026-12-07T10:00:00Z',
  action: 'PLANT_CHAT_ACCESS_CHANGED',
  admin_email: 'owner@budtale.test',
  target_type: 'user',
  target_id: ROW.id,
  snapshot: { admin_id: 'a1', enabled: true },
};
const CHAT_OFF = { ...CHAT_ON, id: 'e2', at: '2026-12-07T09:00:00Z', snapshot: { admin_id: 'a1', enabled: false } };
const SIGNED_IN = {
  id: 'e1',
  at: '2026-12-07T08:00:00Z',
  action: 'ADMIN_SIGNED_IN',
  admin_email: null,
  target_type: 'admin',
  target_id: 'a2',
  snapshot: {},
};

function auditReturns(items: unknown[], total = items.length) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(`${API}/admin/audit`, ({ request }) => {
      const params = new URL(request.url).searchParams;
      queries.push(params);
      return ok(items, page(total, Number(params.get('page') ?? 1), 50));
    }),
  );
  return queries;
}

const rows = async () => (await screen.findAllByRole('row')).slice(1);

describe('audit log', () => {
  it('lists admin actions in plain words, in the order given', async () => {
    auditReturns([CHAT_ON, CHAT_OFF, SIGNED_IN]);
    renderApp('/audit');
    const [on, off, signedIn] = await rows();
    expect(within(on!).getByText('Plant chat changed')).toBeInTheDocument();
    expect(within(on!).getByText('7 Dec 2026, 3:30 pm')).toBeInTheDocument();
    expect(within(on!).getByText('owner@budtale.test')).toBeInTheDocument();
    expect(within(on!).getByText('Turned on')).toBeInTheDocument();
    expect(within(off!).getByText('Turned off')).toBeInTheDocument();
    expect(within(signedIn!).getByText('Admin signed in')).toBeInTheDocument();
  });

  it('links a gardener target to their page', async () => {
    auditReturns([CHAT_ON]);
    renderApp('/audit');
    const [row] = await rows();
    expect(within(row!).getByRole('link', { name: 'Gardener' })).toHaveAttribute('href', `/users/${ROW.id}`);
  });

  it('shows a removed admin', async () => {
    auditReturns([SIGNED_IN]);
    renderApp('/audit');
    const [row] = await rows();
    expect(within(row!).getByText('Removed admin')).toBeInTheDocument();
  });

  it('filters by one action, from the first page', async () => {
    const queries = auditReturns([CHAT_ON], 120);
    renderApp('/audit');
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(queries.at(-1)?.get('page')).toBe('2'));
    const filter = screen.getByLabelText('Action');
    expect(within(filter).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'All admin actions',
      'Admin signed in',
      'Plant chat changed',
      'Gardener signed out',
    ]);
    await userEvent.selectOptions(filter, 'Plant chat changed');
    await waitFor(() => expect(queries.at(-1)?.get('action')).toBe('PLANT_CHAT_ACCESS_CHANGED'));
    expect(queries.at(-1)?.get('page')).toBe('1');
  });

  it('pages through the log', async () => {
    const queries = auditReturns([CHAT_ON], 120);
    renderApp('/audit');
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    expect(queries.at(-1)?.get('page')).toBe('2');
  });

  it('says when there is nothing yet', async () => {
    auditReturns([]);
    renderApp('/audit');
    expect(await screen.findByText('No admin actions yet')).toBeInTheDocument();
  });
});
