import { createContext, useContext } from 'react';
import { z } from 'zod';
import { ApiError } from './errors';
import type { AdminSession } from './session';

type Query = Record<string, string | number | undefined>;

export const pageMetaSchema = z.object({
  page: z.number(),
  page_size: z.number(),
  total_items: z.number(),
  total_pages: z.number(),
  has_next: z.boolean(),
  has_previous: z.boolean(),
});
export type PageMeta = z.infer<typeof pageMetaSchema>;

export interface Page<T> {
  items: T[];
  pagination: PageMeta;
}

export interface AdminApi {
  get<T>(path: string, schema: z.ZodType<T>, query?: Query): Promise<T>;
  getPage<T>(path: string, item: z.ZodType<T>, query?: Query): Promise<Page<T>>;
  send<T>(method: 'POST' | 'PUT', path: string, body: unknown, schema: z.ZodType<T>): Promise<T>;
  /** POST with no body that answers 204. */
  post(path: string): Promise<void>;
}

const errorEnvelope = z.object({
  success: z.literal(false),
  error: z.object({ code: z.string(), message: z.string() }),
});
const successEnvelope = z.object({
  success: z.literal(true),
  data: z.unknown(),
  pagination: pageMetaSchema.optional(),
});

/** The admin API: unwraps the envelope, checks answers with zod, ends the session on 401. */
export function createApiClient({
  baseUrl,
  session,
  fetchImpl = (...args) => fetch(...args),
}: {
  baseUrl: string;
  session: AdminSession;
  fetchImpl?: typeof fetch;
}): AdminApi {
  async function request(path: string, init: RequestInit, query?: Query) {
    const url = new URL(baseUrl + path);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
    }
    const headers = new Headers(init.headers);
    const token = session.get().token;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    let response: Response;
    try {
      response = await fetchImpl(url, { ...init, headers });
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server');
    }
    // Only a rejected token ends the session; a failed sign-in (no token sent) is just a wrong password.
    if (response.status === 401 && token) session.expire();
    if (response.status === 204) return { data: undefined, pagination: undefined };
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const parsed = errorEnvelope.safeParse(body);
      throw parsed.success
        ? new ApiError(response.status, parsed.data.error.code, parsed.data.error.message)
        : new ApiError(response.status, 'BAD_RESPONSE', response.statusText);
    }
    const parsed = successEnvelope.safeParse(body);
    if (!parsed.success) throw new ApiError(response.status, 'CONTRACT_MISMATCH', `Unexpected response from ${path}`);
    return parsed.data;
  }

  function check<T>(schema: z.ZodType<T>, value: unknown, path: string): T {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new ApiError(200, 'CONTRACT_MISMATCH', `Unexpected response from ${path}`);
    return parsed.data;
  }

  return {
    async get(path, schema, query) {
      return check(schema, (await request(path, { method: 'GET' }, query)).data, path);
    },
    async getPage(path, item, query) {
      const res = await request(path, { method: 'GET' }, query);
      if (!res.pagination) throw new ApiError(200, 'CONTRACT_MISMATCH', `Missing pagination from ${path}`);
      return { items: check(z.array(item), res.data, path), pagination: res.pagination };
    },
    async send(method, path, body, schema) {
      const res = await request(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return check(schema, res.data, path);
    },
    async post(path) {
      await request(path, { method: 'POST' });
    },
  };
}

const ApiContext = createContext<AdminApi | null>(null);
export const ApiProvider = ApiContext.Provider;

export function useApi(): AdminApi {
  const api = useContext(ApiContext);
  if (!api) throw new TypeError('useApi must be used inside <ApiProvider>');
  return api;
}
