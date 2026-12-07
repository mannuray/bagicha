import { HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

export const API = 'http://api.test/api/v1';
export const server = setupServer();

export const ok = (data: unknown, extra: object = {}) =>
  HttpResponse.json({ success: true, data, request_id: 'r', timestamp: 't', ...extra });

export const fail = (status: number, code: string, message = 'nope') =>
  HttpResponse.json({ success: false, error: { code, message, details: null } }, { status });

export const page = (total: number, pageNo = 1, pageSize = 20) => ({
  pagination: {
    page: pageNo,
    page_size: pageSize,
    total_items: total,
    total_pages: Math.ceil(total / pageSize),
    has_next: pageNo * pageSize < total,
    has_previous: pageNo > 1,
  },
});
