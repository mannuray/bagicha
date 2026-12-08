import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, ok, page, server } from '../../test/msw';
import { renderApp } from '../../test/render';

const TOMATO = {
  key: 'tomato',
  name: 'Tomato',
  hindi_name: 'टमाटर',
  family: 'Solanaceae',
  journey: 'NURSERY',
  status: 'APPROVED',
  readable: true,
};
const BROKEN = { key: 'zz_bad', name: 'zz_bad', hindi_name: null, family: null, journey: null, status: 'DRAFT', readable: false };

function catalogueReturns(rows: unknown[], total = rows.length) {
  const calls: Array<{ kind: string; params: URLSearchParams }> = [];
  server.use(
    http.get(`${API}/admin/catalogue`, () => ok({ version: 14, counts: { APPROVED: 57, DRAFT: 2, RETIRED: 0 } })),
    http.get(`${API}/admin/catalogue/:kind`, ({ request, params }) => {
      const query = new URL(request.url).searchParams;
      calls.push({ kind: String(params.kind), params: query });
      return ok(rows, page(total, Number(query.get('page') ?? 1)));
    }),
  );
  return calls;
}

describe('plant catalogue', () => {
  it('shows the version and the counts, leaving out a zero', async () => {
    catalogueReturns([TOMATO]);
    renderApp('/plants');
    expect(await screen.findByText('Catalogue version 14')).toBeInTheDocument();
    expect(screen.getByText('57 approved · 2 draft')).toBeInTheDocument();
  });

  it('lists vegetables first, each with its words and status', async () => {
    const calls = catalogueReturns([TOMATO, BROKEN]);
    renderApp('/plants');
    const row = (await screen.findByRole('link', { name: 'Tomato' })).closest('tr')!;
    expect(within(row).getByText('टमाटर')).toBeInTheDocument();
    expect(within(row).getByText('Solanaceae')).toBeInTheDocument();
    expect(within(row).getByText('Nursery')).toBeInTheDocument();
    expect(within(row).getByText('Approved')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tomato' })).toHaveAttribute('href', '/plants/crops/tomato');
    const broken = screen.getByText('zz_bad').closest('tr')!;
    expect(within(broken).getByText("Can't be read")).toBeInTheDocument();
    expect(within(broken).getByText('Draft')).toBeInTheDocument();
    expect(calls[0]!.kind).toBe('crops');
  });

  it('opens an entry from anywhere on its row', async () => {
    catalogueReturns([TOMATO]);
    const opened: string[] = [];
    server.use(
      http.get(`${API}/admin/catalogue/:kind/:key`, ({ params }) => {
        opened.push(`${params.kind}/${params.key}`);
        return ok({ key: 'tomato', kind: 'crops', status: 'APPROVED', readable: false, problems: [] });
      }),
    );
    renderApp('/plants');
    await userEvent.click(await screen.findByText('Solanaceae'));
    await waitFor(() => expect(opened).toEqual(['crops/tomato']));
  });

  it('has a tab for every kind and opens one from page 1', async () => {
    const calls = catalogueReturns([TOMATO], 45);
    renderApp('/plants');
    const tabs = await screen.findByRole('navigation', { name: 'Catalogue lists' });
    expect(within(tabs).getAllByRole('link').map((l) => l.textContent)).toEqual([
      'Vegetables',
      'Seasonal flowers',
      'Fruit trees',
      'Perennial flowers',
      'Season tips',
      'Advice',
    ]);
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(calls.at(-1)!.params.get('page')).toBe('2'));
    await userEvent.click(within(tabs).getByRole('link', { name: 'Fruit trees' }));
    await waitFor(() => expect(calls.at(-1)!.kind).toBe('fruit-types'));
    expect(calls.at(-1)!.params.get('page')).toBe('1');
  });

  it('searches as you type and filters by status, from page 1', async () => {
    const calls = catalogueReturns([TOMATO], 45);
    renderApp('/plants');
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await userEvent.type(screen.getByLabelText('Search'), 'tam');
    await waitFor(() => expect(calls.at(-1)!.params.get('q')).toBe('tam'));
    expect(calls.at(-1)!.params.get('page')).toBe('1');
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'Draft');
    await waitFor(() => expect(calls.at(-1)!.params.get('status')).toBe('DRAFT'));
    expect(calls.at(-1)!.params.get('q')).toBe('tam');
  });

  it('says when a list is empty', async () => {
    catalogueReturns([]);
    renderApp('/plants');
    expect(await screen.findByText('Nothing here')).toBeInTheDocument();
  });

  it('links to what gardeners grow', async () => {
    catalogueReturns([]);
    renderApp('/plants');
    expect(await screen.findByRole('link', { name: 'What gardeners grow' })).toHaveAttribute('href', '/plants/growing');
  });
});
