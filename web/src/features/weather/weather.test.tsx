import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fail, ok } from '../../test/fixtures';
import { API, server } from '../../test/msw/server';
import { renderWithApp } from '../../test/render';
import { WeatherHero, WeatherTip } from '.';

const WeatherCard = () => (
  <WeatherHero eyebrow="Patna">
    <h1>Good afternoon</h1>
  </WeatherHero>
);

const weather = {
  weather: {
    now: { temp_c: 27.4, condition: 'PARTLY_CLOUDY' },
    today: { max_c: 28.1, min_c: 14.2, rain_chance: 70, rain_mm: 4.2 },
  },
  tip: null as string | null,
  source: 'Open-Meteo',
};

function serve(body: unknown, status = 200) {
  let calls = 0;
  server.use(
    http.get(`${API}/weather`, () => {
      calls += 1;
      return HttpResponse.json(status === 200 ? ok(body) : fail('X'), { status });
    }),
  );
  return () => calls;
}

describe('WeatherCard', () => {
  it('shows now, today and the credit', async () => {
    serve(weather);
    renderWithApp(<WeatherCard />);
    const card = await screen.findByRole('region', { name: /weather/i });
    expect(card).toHaveTextContent('27°');
    expect(card).toHaveTextContent(/partly cloudy/i);
    expect(screen.getByRole('meter', { name: /today/i })).toBeInTheDocument();
    expect(document.body).toHaveTextContent(/low 14°.*high 28°/i);
    expect(document.body).toHaveTextContent(/70% rain/i);
    expect(document.body).toHaveTextContent(/open-meteo/i);
  });

  it('shows the gardening tip under the hero when the weather calls for one', async () => {
    serve({ ...weather, tip: 'Very hot day ahead: water the soil lightly.' });
    renderWithApp(<WeatherTip />);
    const tip = await screen.findByRole('note', { name: /weather tip/i });
    expect(tip).toHaveTextContent('Very hot day ahead: water the soil lightly.');
  });

  it('shows no tip line on an ordinary day', async () => {
    const calls = serve(weather);
    renderWithApp(<WeatherTip />);
    await waitFor(() => expect(calls()).toBe(1));
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('works with a server that sends no tip yet', async () => {
    const { tip: _tip, ...older } = weather;
    serve(older);
    renderWithApp(<WeatherCard />);
    expect(await screen.findByRole('region', { name: /weather/i })).toHaveTextContent('27°');
  });

  const withWeather = (now: object, today: object = {}) => ({
    ...weather,
    weather: {
      now: { ...weather.weather.now, ...now },
      today: { ...weather.weather.today, ...today },
    },
  });

  it('a clear day gets the sunny look and the low-to-high bar, with no rain bar', async () => {
    serve(withWeather({ condition: 'CLEAR' }, { rain_chance: 0 }));
    renderWithApp(<WeatherCard />);
    const card = await screen.findByRole('region', { name: /weather/i });
    expect(card).toHaveAttribute('data-mood', 'sun');
    expect(screen.getByRole('meter', { name: /today/i })).toHaveAttribute('aria-valuenow', '27');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('a rainy day gets the rain look with a rain-chance bar and the expected amount', async () => {
    serve(withWeather({ condition: 'HEAVY_RAIN' }, { rain_chance: 80, rain_mm: 18.4 }));
    renderWithApp(<WeatherCard />);
    const card = await screen.findByRole('region', { name: /weather/i });
    expect(card).toHaveAttribute('data-mood', 'rain');
    const bar = screen.getByRole('progressbar', { name: /chance of rain/i });
    expect(bar).toHaveAttribute('aria-valuenow', '80');
    expect(document.body).toHaveTextContent(/18 mm/);
    expect(screen.queryByRole('meter')).not.toBeInTheDocument();
  });

  it('a cold day gets the cold look with a low-to-high bar marking now', async () => {
    serve(withWeather({ condition: 'CLEAR', temp_c: 12 }, { min_c: 8.6, max_c: 22 }));
    renderWithApp(<WeatherCard />);
    const card = await screen.findByRole('region', { name: /weather/i });
    expect(card).toHaveAttribute('data-mood', 'cold');
    const range = screen.getByRole('meter', { name: /today/i });
    expect(range).toHaveAttribute('aria-valuemin', '9');
    expect(range).toHaveAttribute('aria-valuemax', '22');
    expect(range).toHaveAttribute('aria-valuenow', '12');
  });

  it('a grey day gets the calm look', async () => {
    serve(withWeather({ condition: 'FOG' }));
    renderWithApp(<WeatherCard />);
    expect(await screen.findByRole('region', { name: /weather/i })).toHaveAttribute('data-mood', 'calm');
    expect(screen.getByRole('meter', { name: /today/i })).toBeInTheDocument();
  });

  it('is hidden when there is no weather for the user, leaving the greeting', async () => {
    const calls = serve({ weather: null, source: null });
    renderWithApp(<WeatherCard />);
    await waitFor(() => expect(calls()).toBe(1));
    expect(screen.queryByRole('region', { name: /weather/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('meter')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Good afternoon' })).toBeInTheDocument();
    expect(screen.getByText('Patna')).toBeInTheDocument();
  });

  it('is hidden, not an error, when the request fails', async () => {
    const calls = serve(null, 500);
    renderWithApp(<WeatherCard />);
    await waitFor(() => expect(calls()).toBeGreaterThan(0));
    expect(screen.queryByRole('region', { name: /weather/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
