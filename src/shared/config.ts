/**
 * Environment profiles (mirrors the backend's Spring profiles):
 *   development → .env.development  (local backend)
 *   remote      → .env.remote       (local frontend, deployed backend)
 *   production  → .env.production   (deployed everything)
 * Personal overrides go in `.env.local` / `.env.<mode>.local` (gitignored).
 */
const rawBaseUrl = import.meta.env.VITE_API_BASE_URL;
if (!rawBaseUrl) {
  throw new Error(
    `VITE_API_BASE_URL is not set for mode "${import.meta.env.MODE}". ` +
      'Check the matching .env.<mode> profile file (see .env.example).',
  );
}

/** Base URL of the Wind Turbine API, no trailing slash. */
export const API_BASE_URL: string = rawBaseUrl.replace(/\/$/, '');

/** Human label for the active profile — shown as a badge when not production. */
export const ENV_LABEL: string = import.meta.env.VITE_ENV_LABEL ?? import.meta.env.MODE;

export const IS_PRODUCTION_PROFILE = ENV_LABEL === 'production';

/** TimescaleDB retention drops chunks older than 90 days (backend V2 migration). */
export const RETENTION_DAYS = 90;

/** Server-side cap on `limit` query params (backend QueryArgs.MAX_LIMIT). */
export const MAX_LIMIT = 1000;

/** Request timeout. Cloud Run cold starts can take several seconds. */
export const REQUEST_TIMEOUT_MS = 30_000;

/** Severity classification thresholds (ratio = reconstructionError / threshold). */
export const RATIO_MEDIUM = 1.5;
export const RATIO_HIGH = 2.0;
