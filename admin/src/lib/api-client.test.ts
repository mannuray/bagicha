import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { API, fail, ok, page, server } from '../test/msw';
import { createApiClient } from './api-client';
import { ApiError } from './errors';
import { createAdminSession, memoryStorage } from './session';

function setup() {
  const session = createAdminSession(memoryStorage());
  session.signIn('tok', { id: 'a1', email: 'owner@budtale.test' });
  return { session, api: createApiClient({ baseUrl: API, session }) };
}

describe('admin api client', () => {
  it('unwraps data and sends the admin token', async () => {
    let auth: string | null = null;
    server.use(
      http.get(`${API}/admin/dashboard`, ({ request }) => {
        auth = request.headers.get('Authorization');
        return ok({ n: 1 });
      }),
    );
    await expect(setup().api.get('/admin/dashboard', z.object({ n: z.number() }))).resolves.toEqual({ n: 1 });
    expect(auth).toBe('Bearer tok');
  });

  it('returns items and pagination for a page', async () => {
    server.use(http.get(`${API}/admin/users`, () => ok([{ id: 'u1' }], page(1))));
    const res = await setup().api.getPage('/admin/users', z.object({ id: z.string() }), { q: 'mali' });
    expect(res.items).toEqual([{ id: 'u1' }]);
    expect(res.pagination.total_items).toBe(1);
  });

  it('sends query values and leaves out empty ones', async () => {
    let url = '';
    server.use(
      http.get(`${API}/admin/users`, ({ request }) => {
        url = request.url;
        return ok([], page(0));
      }),
    );
    await setup().api.getPage('/admin/users', z.unknown(), { q: '', page: 2 });
    expect(new URL(url).searchParams.toString()).toBe('page=2');
  });

  it('maps an error envelope to ApiError with its code', async () => {
    server.use(http.get(`${API}/admin/users/u9`, () => fail(404, 'USER_NOT_FOUND')));
    const err = await setup().api.get('/admin/users/u9', z.unknown()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 404, code: 'USER_NOT_FOUND' });
  });

  it('ends the admin session on 401', async () => {
    server.use(http.get(`${API}/admin/dashboard`, () => fail(401, 'UNAUTHORIZED')));
    const { api, session } = setup();
    await expect(api.get('/admin/dashboard', z.unknown())).rejects.toMatchObject({ status: 401 });
    expect(session.get()).toMatchObject({ token: null, expired: true });
  });

  it('posts with no answer body (204)', async () => {
    let method = '';
    server.use(
      http.post(`${API}/admin/users/u1/sign-out`, ({ request }) => {
        method = request.method;
        return new Response(null, { status: 204 });
      }),
    );
    await expect(setup().api.post('/admin/users/u1/sign-out')).resolves.toBeUndefined();
    expect(method).toBe('POST');
  });

  it('treats an answer that does not match the schema as an error', async () => {
    server.use(http.get(`${API}/admin/dashboard`, () => ok({ n: 'one' })));
    await expect(setup().api.get('/admin/dashboard', z.object({ n: z.number() }))).rejects.toMatchObject({
      code: 'CONTRACT_MISMATCH',
    });
  });
});
