import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, fail, ok, server } from '../../test/msw';
import { renderApp } from '../../test/render';

const EAST = {
  key: 'EAST_INDIA',
  climate_group: 'PLAINS',
  states: 2,
  districts: 3,
  gardeners: 5,
  state_list: [
    { name: 'Bihar', districts: ['Gaya', 'Patna'] },
    { name: 'Odisha', districts: ['Puri'] },
  ],
  fruit_types: [
    { key: 'mango', name: 'Mango', status: 'APPROVED', same_as: 'NORTH_INDIA' },
    { key: 'litchi', name: 'Litchi', status: 'DRAFT', same_as: null },
  ],
  season_guide: { key: 'EAST_INDIA', status: 'APPROVED' },
};

describe('region page', () => {
  it('lays out a region', async () => {
    server.use(http.get(`${API}/admin/reference/regions/EAST_INDIA`, () => ok(EAST)));
    renderApp('/plants/reference/regions/EAST_INDIA');
    expect(await screen.findByRole('heading', { name: 'East India' })).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Climate group' })).getByText('Plains')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Gardeners' })).getByText('5')).toBeInTheDocument();
    const bihar = screen.getByRole('region', { name: 'Bihar' });
    expect(within(bihar).getByText('Patna')).toBeInTheDocument();
    const mango = screen.getByRole('link', { name: 'View Mango' });
    expect(mango).toHaveAttribute('href', '/plants/fruit-types/mango');
    expect(within(mango.closest('tr')!).getByText('Same as North India')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'View Litchi' }).closest('tr')!).getByText('Draft')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View season tips' })).toHaveAttribute('href', '/plants/season-guide/EAST_INDIA');
  });

  it('says when a region has no tree care or season tips yet', async () => {
    server.use(
      http.get(`${API}/admin/reference/regions/HILLS_COOL`, () =>
        ok({ ...EAST, key: 'HILLS_COOL', climate_group: 'HILLS', gardeners: 0, fruit_types: [], season_guide: null }),
      ),
    );
    renderApp('/plants/reference/regions/HILLS_COOL');
    expect(await screen.findByText('No tree care for this region yet')).toBeInTheDocument();
    expect(screen.getByText('No season tips for this region yet')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Gardeners' })).getByText('0')).toBeInTheDocument();
  });

  it('says when there is no such region', async () => {
    server.use(http.get(`${API}/admin/reference/regions/MARS`, () => fail(404, 'REGION_NOT_FOUND')));
    renderApp('/plants/reference/regions/MARS');
    expect(await screen.findByText('No such region')).toBeInTheDocument();
  });
});
