import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, fail, ok, server } from '../test/msw';
import { ROW } from '../test/fixtures';
import { renderApp } from '../test/render';

const DETAIL = {
  ...ROW,
  plant_chat: false,
  region_cluster: 'IGP',
  plants_growing: 2,
  plants_ended: 1,
  subscription_tier: 'FREE',
  premium_expires_at: null,
  deletion_due_at: null,
};
const PATH = `${API}/admin/users/${ROW.id}`;

function field(label: string) {
  return screen.getByRole('group', { name: label });
}

describe('one gardener', () => {
  it('shows every account detail', async () => {
    server.use(http.get(PATH, () => ok(DETAIL)));
    renderApp(`/users/${ROW.id}`);
    expect(await screen.findByRole('heading', { name: 'Mali Ram' })).toBeInTheDocument();
    const expected: Array<[string, string]> = [
      ['Email', 'mali@example.test'],
      ['District', 'Patna'],
      ['Region', 'IGP'],
      ['Joined', '2 Nov 2026'],
      ['Last seen', 'never'],
      ['Plants', '2 growing, 1 ended'],
      ['Paid', 'Free'],
      ['Waiting to be deleted', 'No'],
      ['Plant chat', 'Chat off'],
    ];
    for (const [label, value] of expected) expect(within(field(label)).getByText(value)).toBeInTheDocument();
  });

  it('shows premium expiry and a deletion date', async () => {
    server.use(
      http.get(PATH, () =>
        ok({ ...DETAIL, subscription_tier: 'PREMIUM', premium_expires_at: '2026-12-07T10:00:00Z', deletion_due_at: '2027-01-07T10:00:00Z' }),
      ),
    );
    renderApp(`/users/${ROW.id}`);
    await screen.findByRole('heading', { name: 'Mali Ram' });
    expect(within(field('Paid')).getByText('Premium until 7 Dec 2026')).toBeInTheDocument();
    expect(within(field('Waiting to be deleted')).getByText('Due 7 Jan 2027')).toBeInTheDocument();
  });

  it('turns plant chat on after a confirmation', async () => {
    let body: unknown;
    server.use(
      http.get(PATH, () => ok(DETAIL)),
      http.put(`${PATH}/plant-chat`, async ({ request }) => {
        body = await request.json();
        return ok({ ...DETAIL, plant_chat: true });
      }),
    );
    renderApp(`/users/${ROW.id}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Turn plant chat on' }));
    expect(screen.getByText('Are you sure?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await within(field('Plant chat')).findByText('Chat on')).toBeInTheDocument();
    expect(body).toEqual({ enabled: true });
    expect(screen.getByRole('button', { name: 'Turn plant chat off' })).toBeInTheDocument();
  });

  it('signs the gardener out everywhere after a confirmation', async () => {
    let calls = 0;
    server.use(
      http.get(PATH, () => ok(DETAIL)),
      http.post(`${PATH}/sign-out`, () => {
        calls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderApp(`/users/${ROW.id}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out everywhere' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Signed out on every device')).toBeInTheDocument();
    expect(calls).toBe(1);
  });

  it('sends nothing when the confirmation is cancelled', async () => {
    let calls = 0;
    server.use(
      http.get(PATH, () => ok(DETAIL)),
      http.post(`${PATH}/sign-out`, () => {
        calls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
      http.put(`${PATH}/plant-chat`, () => {
        calls += 1;
        return ok(DETAIL);
      }),
    );
    renderApp(`/users/${ROW.id}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out everywhere' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Turn plant chat on' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Are you sure?')).not.toBeInTheDocument();
    expect(calls).toBe(0);
  });

  it('says when there is no such gardener', async () => {
    server.use(http.get(PATH, () => fail(404, 'USER_NOT_FOUND')));
    renderApp(`/users/${ROW.id}`);
    expect(await screen.findByText('No such gardener')).toBeInTheDocument();
  });
});
