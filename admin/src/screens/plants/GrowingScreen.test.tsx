import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, fail, ok, server } from '../../test/msw';
import { renderApp } from '../../test/render';

const OVERVIEW = {
  districts: ['Gaya', 'Patna'],
  most_grown: [
    { key: 'mango', name: 'Mango', plants: 4, gardeners: 3 },
    { key: 'crop:tomato', name: 'Tomato', plants: 1, gardeners: 1 },
  ],
  not_in_catalogue: [{ key: 'rudraksha', name: 'rudraksha', plants: 2, gardeners: 2, draft_exists: true }],
  care_not_reviewed: [],
};

function overviewReturns(body = OVERVIEW) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(`${API}/admin/plants/overview`, ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return ok(body);
    }),
  );
  return queries;
}

describe('what gardeners grow', () => {
  it('shows the three tables with counts', async () => {
    overviewReturns();
    renderApp('/plants/growing');
    const most = await screen.findByRole('table', { name: 'Most grown' });
    const mango = within(most).getByText('Mango').closest('tr')!;
    expect(within(mango).getByText('4')).toBeInTheDocument();
    expect(within(mango).getByText('3')).toBeInTheDocument();
    const missing = screen.getByRole('table', { name: 'Not in the catalogue' });
    expect(within(missing).getByText('rudraksha')).toBeInTheDocument();
    expect(within(missing).getByText('Draft exists')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Care not reviewed yet' })).toHaveTextContent('None');
  });

  it('filters by district', async () => {
    const queries = overviewReturns();
    renderApp('/plants/growing');
    const select = await screen.findByLabelText('District');
    await waitFor(() => expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['All districts', 'Gaya', 'Patna']));
    await userEvent.selectOptions(select, 'Patna');
    await waitFor(() => expect(queries.at(-1)?.get('district')).toBe('Patna'));
    expect(queries[0]?.get('district')).toBeNull();
  });

  it('offers to try again after an error', async () => {
    server.use(http.get(`${API}/admin/plants/overview`, () => fail(500, 'INTERNAL_SERVER_ERROR')));
    renderApp('/plants/growing');
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
