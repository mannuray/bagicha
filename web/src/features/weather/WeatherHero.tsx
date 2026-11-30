import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui';
import { useWeather, type WeatherResponse } from './api';

const ICONS: Record<string, string> = {
  CLEAR: 'sunny',
  PARTLY_CLOUDY: 'partly_cloudy_day',
  CLOUDY: 'cloud',
  FOG: 'foggy',
  DRIZZLE: 'rainy_light',
  RAIN: 'rainy',
  HEAVY_RAIN: 'rainy_heavy',
  THUNDERSTORM: 'thunderstorm',
  SNOW: 'weather_snowy',
};

type Weather = NonNullable<WeatherResponse['weather']>;
type Mood = 'sun' | 'rain' | 'cold' | 'calm';

const WET = new Set(['DRIZZLE', 'RAIN', 'HEAVY_RAIN', 'THUNDERSTORM']);
const BRIGHT = new Set(['CLEAR', 'PARTLY_CLOUDY']);
/** A look, not advice: at or below this low the hero turns wintry. Cold-night tips stay the server's call. */
const COOL_LOW_C = 10;

/** Rain wins (it changes what to do today), then a cold day, then sun; grey days stay calm. */
function moodOf({ now, today }: Weather): Mood {
  if (WET.has(now.condition)) return 'rain';
  if (now.condition === 'SNOW' || today.min_c <= COOL_LOW_C) return 'cold';
  if (BRIGHT.has(now.condition)) return 'sun';
  return 'calm';
}

/** A light wash over the hero photo, tinted by the weather. */
const WASH: Record<Mood, { overlay: string; icon: string }> = {
  sun: { overlay: 'bg-[radial-gradient(circle_at_85%_30%,rgba(255,211,107,0.35),transparent_55%)]', icon: 'text-[#ffd36b]' },
  rain: { overlay: 'bg-primary/35', icon: 'text-primary-fixed' },
  cold: { overlay: 'bg-[radial-gradient(circle_at_85%_30%,rgba(204,234,214,0.3),transparent_60%)]', icon: 'text-primary-fixed' },
  calm: { overlay: 'bg-on-primary/5', icon: 'text-on-primary' },
};

const deg = (c: number) => `${Math.round(c)}°`;

/**
 * The home hero's text with today's weather set into it (Stitch "Home hero
 * with weather", option 1): the greeting on the left, the temperature on the
 * right like a masthead, and a line along the bottom with the day's range (or
 * the rain, on a wet day). Without weather it is just the eyebrow and greeting:
 * weather is never made up.
 */
export function WeatherHero({ eyebrow, children }: { eyebrow: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  const { data } = useWeather();
  const weather = data?.weather && data.source ? data.weather : null;
  const mood = weather ? moodOf(weather) : null;
  const wash = mood ? WASH[mood] : null;

  return (
    <>
      {wash && <div className={`absolute inset-0 ${wash.overlay}`} aria-hidden />}
      <p className="relative font-label text-xs uppercase tracking-widest text-primary-fixed drop-shadow-[0_1px_6px_rgba(6,32,20,0.7)]">{eyebrow}</p>
      <div className="relative mt-2 flex items-center gap-3">
        <div className="min-w-0 flex-1">{children}</div>
        {weather && wash && (
          <section aria-labelledby="weather-heading" data-mood={mood} className="shrink-0 text-right">
            <h2 id="weather-heading" className="sr-only">
              {t('weather.title')}
            </h2>
            <p className="flex items-start justify-end gap-1">
              <Icon name={ICONS[weather.now.condition]} className={`mt-1 text-[22px] ${wash.icon}`} />
              <span className="font-headline text-[44px] leading-none">{deg(weather.now.temp_c)}</span>
            </p>
            <p className={`font-body text-xs font-semibold ${wash.icon}`}>{t(`weather.condition.${weather.now.condition}`)}</p>
          </section>
        )}
      </div>
      {weather && (
        <div className="relative mt-4 border-t border-on-primary/15 pt-3">
          {mood === 'rain' ? (
            <RainBar chance={weather.today.rain_chance} mm={weather.today.rain_mm} />
          ) : (
            <div className="flex items-center gap-3">
              <RangeBar now={weather.now.temp_c} min={weather.today.min_c} max={weather.today.max_c} />
              <span className="flex shrink-0 items-center gap-1 border-l border-on-primary/20 pl-3 font-body text-[11px] font-semibold text-on-primary/85">
                <Icon name="water_drop" className="text-[14px] text-primary-fixed" />
                {t('weather.rainShort', { chance: Math.round(weather.today.rain_chance) })}
              </span>
            </div>
          )}
          <p className="mt-1.5 text-right font-body text-[9px] uppercase tracking-wider text-on-primary/55">
            {t('weather.source', { source: data?.source })}
          </p>
        </div>
      )}
    </>
  );
}

/** The server's one gardening line for heavy rain, a very hot day or a cold night; nothing on an ordinary day. */
export function WeatherTip() {
  const { t } = useTranslation();
  const { data } = useWeather();
  if (!data?.weather || !data.tip) return null;
  return (
    <p
      role="note"
      aria-label={t('weather.tipLabel')}
      className="flex items-start gap-2 rounded-2xl bg-secondary/10 px-3 py-2 font-body text-sm font-semibold text-secondary"
    >
      <Icon name={ICONS[data.weather.now.condition]} className="text-[18px]" />
      <span>{data.tip}</span>
    </p>
  );
}

function RainBar({ chance, mm }: { chance: number; mm: number }) {
  const { t } = useTranslation();
  const pct = Math.max(0, Math.min(100, Math.round(chance)));
  return (
    <div className="space-y-1">
      <p className="flex justify-between gap-2 font-body text-[11px] font-semibold text-on-primary/85">
        <span>{pct}%</span>
        {mm >= 1 && <span>{t('weather.rainAmount', { mm: Math.round(mm) })}</span>}
      </p>
      <div
        role="progressbar"
        aria-label={t('weather.rainChance', { chance: pct })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-1.5 overflow-hidden rounded-full bg-on-primary/20"
      >
        <div className="h-full rounded-full bg-primary-fixed" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function RangeBar({ now, min, max }: { now: number; min: number; max: number }) {
  const { t } = useTranslation();
  const lo = Math.round(min);
  const hi = Math.max(Math.round(max), lo + 1);
  const at = Math.max(lo, Math.min(hi, Math.round(now)));
  const left = ((at - lo) / (hi - lo)) * 100;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 font-body text-[11px] font-semibold text-on-primary/85">
      <span>
        <span className="sr-only">{t('weather.low', { low: '' })}</span>
        {deg(lo)}
      </span>
      <div
        role="meter"
        aria-label={t('weather.range')}
        aria-valuemin={lo}
        aria-valuemax={hi}
        aria-valuenow={at}
        className="relative h-1.5 flex-1 rounded-full bg-gradient-to-r from-[#9fd3c0] to-[#ffd36b]"
      >
        <span
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-on-primary"
          style={{ left: `${left}%` }}
        />
      </div>
      <span>
        <span className="sr-only">{t('weather.high', { high: '' })}</span>
        {deg(hi)}
      </span>
    </div>
  );
}
