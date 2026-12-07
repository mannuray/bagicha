import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { createAdminSession, memoryStorage } from '../lib/session';
import { API, fail, ok, server } from '../test/msw';
import { renderApp, testAdmin } from '../test/render';

const signedOut = () => createAdminSession(memoryStorage());

async function submit(email = 'owner@budtale.test', password = 'a long password') {
  await userEvent.type(screen.getByLabelText('Email'), email);
  await userEvent.type(screen.getByLabelText('Password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('sign-in', () => {
  it('sends anyone signed out to sign-in', async () => {
    renderApp('/', signedOut());
    expect(await screen.findByRole('heading', { name: 'Budtale admin' })).toBeInTheDocument();
  });

  it('signs in and opens the dashboard', async () => {
    let body: unknown;
    server.use(
      http.post(`${API}/admin/auth/login`, async ({ request }) => {
        body = await request.json();
        return ok({ access_token: 'tok', admin: testAdmin });
      }),
      http.get(`${API}/admin/dashboard`, () =>
        ok({
          gardeners: { total: 0, new_7d: 0, pending_deletion: 0, active_7d: 0 },
          plants_growing: 0,
          scans_7d: 0,
          plant_chat: { users_on: 0, messages_today: 0 },
        }),
      ),
    );
    const { session } = renderApp('/login', signedOut());
    await submit();
    expect(body).toEqual({ email: 'owner@budtale.test', password: 'a long password' });
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(session.get().token).toBe('tok');
  });

  it('says so when the email or password is wrong', async () => {
    server.use(http.post(`${API}/admin/auth/login`, () => fail(401, 'ADMIN_LOGIN_FAILED')));
    renderApp('/login', signedOut());
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is not right');
  });

  it('does not call a wrong password an ended session', async () => {
    server.use(http.post(`${API}/admin/auth/login`, () => fail(401, 'ADMIN_LOGIN_FAILED')));
    const { session } = renderApp('/login', signedOut());
    await submit();
    await screen.findByRole('alert');
    expect(session.get().expired).toBe(false);
  });

  it('says to wait after too many tries', async () => {
    server.use(http.post(`${API}/admin/auth/login`, () => fail(429, 'RATE_LIMITED')));
    renderApp('/login', signedOut());
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries. Wait 15 minutes and try again.');
  });

  it('explains when the admin session ended', async () => {
    const session = signedOut();
    session.signIn('old', testAdmin);
    session.expire();
    renderApp('/', session);
    expect(await screen.findByText('Your admin session ended. Sign in again.')).toBeInTheDocument();
  });
});
