import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, ok, server } from '../../test/msw';
import { renderApp } from '../../test/render';

const TOMATO = { key: 'tomato', name: 'Tomato', kind: 'crops', status: 'APPROVED' };
const REGIONS = [
  { key: 'NORTH_INDIA', climate_group: 'PLAINS', states: 8, districts: 140, gardeners: 12 },
  { key: 'HILLS_COOL', climate_group: 'HILLS', states: 4, districts: 40, gardeners: 0 },
];
const METHODS = [
  {
    key: 'NURSERY_TRANSPLANT', status: 'APPROVED', readable: true, label: 'Nursery, then transplant', journey: 'NURSERY', short: 'nursery', material: null,
    used_by: [TOMATO, { key: 'zz_new', name: 'New tomato', kind: 'crops', status: 'DRAFT' }],
  },
  { key: 'ZZ_BAD', status: 'DRAFT', readable: false, label: null, journey: null, short: null, material: null, used_by: [] },
];
const CARE_STEPS = [
  { key: 'stake', status: 'APPROVED', readable: true, title: 'Stake the {name} plants', label_title: 'Stake', used_by: [TOMATO] },
];

function referenceReturns() {
  server.use(
    http.get(`${API}/admin/reference/regions`, () => ok(REGIONS)),
    http.get(`${API}/admin/reference/methods`, () => ok(METHODS)),
    http.get(`${API}/admin/reference/care-steps`, () => ok(CARE_STEPS)),
  );
}

describe('plant reference', () => {
  it('is a tab beside the catalogue', async () => {
    referenceReturns();
    renderApp('/plants/reference');
    expect(await screen.findByRole('link', { name: 'Reference' })).toHaveAttribute('href', '/plants/reference');
  });

  it('lists regions with their climate group and gardeners', async () => {
    referenceReturns();
    renderApp('/plants/reference');
    const view = await screen.findByRole('link', { name: 'View North India' });
    expect(view).toHaveAttribute('href', '/plants/reference/regions/NORTH_INDIA');
    const row = view.closest('tr')!;
    expect(within(row).getByText('Plains')).toBeInTheDocument();
    expect(within(row).getByText('140')).toBeInTheDocument();
    expect(within(row).getByText('12')).toBeInTheDocument();
  });

  it('switches to growing methods and links the crops using each', async () => {
    referenceReturns();
    renderApp('/plants/reference');
    await userEvent.click(await screen.findByRole('link', { name: 'Growing methods' }));
    const row = (await screen.findByText('Nursery, then transplant')).closest('tr')!;
    expect(within(row).getByText('Nursery')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Tomato' })).toHaveAttribute('href', '/plants/crops/tomato');
    expect(within(row).getByRole('link', { name: 'New tomato (Draft)' })).toHaveAttribute('href', '/plants/crops/zz_new');
    const table = screen.getByRole('table', { name: 'Growing methods' });
    expect(within(table).queryByText('Open')).not.toBeInTheDocument();
    const bad = screen.getByText('ZZ_BAD').closest('tr')!;
    expect(within(bad).getByText("Can't be read")).toBeInTheDocument();
  });

  it('shows care steps with the crops using them', async () => {
    referenceReturns();
    renderApp('/plants/reference?list=care-steps');
    const row = (await screen.findByText('Stake the {name} plants')).closest('tr')!;
    expect(within(row).getByText('Stake')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Tomato' })).toHaveAttribute('href', '/plants/crops/tomato');
  });
});
