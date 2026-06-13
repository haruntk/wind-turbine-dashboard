import { RETENTION_DAYS } from '@/shared/config';

export type RangePresetId = '24h' | '7d' | '30d' | '90d';

export interface RangePreset {
  id: RangePresetId;
  label: string;
  hours: number;
}

export const RANGE_PRESETS: RangePreset[] = [
  { id: '24h', label: '24 h', hours: 24 },
  { id: '7d', label: '7 d', hours: 24 * 7 },
  { id: '30d', label: '30 d', hours: 24 * 30 },
  { id: '90d', label: '90 d', hours: 24 * RETENTION_DAYS },
];

/** Either a rolling preset (end = now) or a fixed custom window. */
export type TimeRange =
  | { kind: 'preset'; preset: RangePresetId }
  | { kind: 'custom'; startIso: string; endIso: string };

export interface ResolvedRange {
  startIso: string;
  endIso: string;
  label: string;
}

const MINUTE = 60_000;

/**
 * Resolve to concrete ISO instants. "Now" is rounded down to the minute so
 * query keys stay stable between renders and React Query can actually cache.
 */
export function resolveRange(range: TimeRange): ResolvedRange {
  if (range.kind === 'custom') {
    return { startIso: range.startIso, endIso: range.endIso, label: 'custom range' };
  }
  const preset = RANGE_PRESETS.find((p) => p.id === range.preset) ?? RANGE_PRESETS[0]!;
  const end = Math.floor(Date.now() / MINUTE) * MINUTE;
  const start = end - preset.hours * 3_600_000;
  return {
    startIso: new Date(start).toISOString(),
    endIso: new Date(end).toISOString(),
    label: `last ${preset.label.replace(' ', '')}`,
  };
}

const utcFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/** `2026-05-21 11:29:59 UTC` — the canonical timestamp format of the console. */
export function formatInstant(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const parts = utcFormat.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')} UTC`;
}

const shortFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return shortFormat.format(date);
}

export function formatRelative(iso: string, now = Date.now()): string {
  const diffMs = now - Date.parse(iso);
  if (Number.isNaN(diffMs)) return '';
  const abs = Math.abs(diffMs);
  const suffix = diffMs >= 0 ? 'ago' : 'from now';
  if (abs < MINUTE) return 'just now';
  if (abs < 3_600_000) return `${Math.round(abs / MINUTE)} min ${suffix}`;
  if (abs < 86_400_000) return `${Math.round(abs / 3_600_000)} h ${suffix}`;
  return `${Math.round(abs / 86_400_000)} d ${suffix}`;
}

/** mm:ss countdown used by the session indicator. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
