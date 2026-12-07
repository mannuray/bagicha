import { InvariantError } from '../common/errors';
import { validateWeatherEnv } from '../modules/weather/providers/provider-config';

export interface Env {
  DATABASE_URL: string;
  JWT_SECRET: string;
  NODE_ENV?: string;
  /** Google OAuth web client id: the only audience sign-in tokens may have. Sign-in answers 503 without it. */
  GOOGLE_CLIENT_ID?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  OTEL_EXPORTER_OTLP_ENDPOINT?: string;
  OTEL_SERVICE_NAME?: string;
  /** Ordered weather providers ("open-meteo"); unset means Open-Meteo, "none" turns weather off. */
  WEATHER_PROVIDERS?: string;
  /** Open-Meteo paid API key; required for commercial use. */
  OPEN_METEO_API_KEY?: string;
  /** OpenWeatherMap API key; required when WEATHER_PROVIDERS lists openweathermap. */
  OPENWEATHERMAP_API_KEY?: string;
  /** Firebase service-account JSON, base64; push reminders are off without it. Never logged. */
  FCM_SERVICE_ACCOUNT?: string;
  /** Sentry project DSN; crash reports are off without it. */
  SENTRY_DSN?: string;
  LOG_LEVEL?: string;
  WEB_ORIGINS?: string;
  AI_PROVIDER?: 'gemini' | 'fake';
  /** Comma-separated user ids allowed to use plant chat (until payments exist). Unset = nobody. */
  PLANT_CHAT_ALLOWED_USERS?: string;
  [key: string]: unknown;
}

const REQUIRED = ['DATABASE_URL', 'JWT_SECRET'] as const;

/** ConfigModule validator: fails startup when required secrets are absent. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const missing = REQUIRED.filter((key) => {
    const value = raw[key];
    return typeof value !== 'string' || value.trim() === '';
  });
  if (missing.length > 0) {
    throw new InvariantError(
      `Missing required environment variables: ${missing.join(', ')}`,
      { missing },
    );
  }
  const provider = raw.AI_PROVIDER;
  if (provider !== undefined && provider !== 'gemini' && provider !== 'fake') {
    throw new InvariantError('AI_PROVIDER must be "gemini" or "fake"', {
      AI_PROVIDER: provider,
    });
  }
  if (provider === 'fake' && raw.NODE_ENV === 'production') {
    throw new InvariantError('AI_PROVIDER=fake is not allowed in production');
  }
  validateWeatherEnv(raw as Record<string, string | undefined>);
  return raw as Env;
}
