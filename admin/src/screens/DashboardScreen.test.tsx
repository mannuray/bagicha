import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, fail, ok, server } from '../test/msw';
import { renderApp } from '../test/render';

export const DASHBOARD = {
  gardeners: { total: 3, new_7d: 2, pending_deletion: 1, active_7d: 1 },
  plants_growing: 2,
  scans_7d: 1,
  plant_chat: { users_on: 1, messages_today: 2 },
};

describe('dashboard', () => {
  it('shows every number with its label', async () => {
    server.use(http.get(`${API}/admin/dashboard`, () => ok(DASHBOARD)));
    renderApp('/');
    const tiles: Array<[string, string]> = [
      ['Gardeners', '3'],
      ['New this week', '2'],
      ['Active this week', '1'],
      ['Waiting to be deleted', '1'],
      ['Plants growing', '2'],
      ['Scans this week', '1'],
      ['Plant chat on', '1'],
      ['Chat messages today', '2'],
    ];
    for (const [label, value] of tiles) {
      const tile = await screen.findByRole('group', { name: label });
      expect(within(tile).getByText(value)).toBeInTheDocument();
    }
  });

  it('offers to try again after a server error', async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/admin/dashboard`, () => {
        calls += 1;
        return calls === 1 ? fail(500, 'INTERNAL_SERVER_ERROR') : ok(DASHBOARD);
      }),
    );
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('group', { name: 'Gardeners' })).toBeInTheDocument();
  });

  it('shows who is signed in and signs out', async () => {
    server.use(http.get(`${API}/admin/dashboard`, () => ok(DASHBOARD)));
    const { session } = renderApp('/');
    expect(await screen.findByText('owner@budtale.test')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Budtale admin' })).toBeInTheDocument();
    expect(session.get()).toMatchObject({ token: null, expired: false });
  });

  it('links to every section', async () => {
    server.use(http.get(`${API}/admin/dashboard`, () => ok(DASHBOARD)));
    renderApp('/');
    const nav = await screen.findByRole('navigation', { name: 'Sections' });
    expect(within(nav).getByRole('link', { name: /Dashboard/ })).toHaveAttribute('href', '/');
    expect(within(nav).getByRole('link', { name: /Gardeners/ })).toHaveAttribute('href', '/users');
    expect(within(nav).getByRole('link', { name: /Audit log/ })).toHaveAttribute('href', '/audit');
    expect(within(nav).getByRole('link', { name: /Plants/ })).toHaveAttribute('href', '/plants');
  });

  it('sends the admin to sign-in when the session runs out mid-visit', async () => {
    server.use(http.get(`${API}/admin/dashboard`, () => fail(401, 'UNAUTHORIZED')));
    renderApp('/');
    expect(await screen.findByText('Your admin session ended. Sign in again.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Budtale admin' })).toBeInTheDocument();
  });
});
