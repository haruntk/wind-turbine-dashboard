import { type ResolvedRange } from '@/shared/lib/time';

/** Central query-key factory — one source of truth for cache identity. */
export const qk = {
  dashboard: {
    summary: (range: ResolvedRange) =>
      ['dashboard', 'summary', range.startIso, range.endIso] as const,
  },
  anomalies: {
    logs: (filter: { severity?: string; startIso?: string; endIso?: string }) =>
      ['anomalies', 'logs', filter.severity ?? 'all', filter.startIso, filter.endIso] as const,
    log: (id: number) => ['anomalies', 'log', id] as const,
    results: (range: ResolvedRange) =>
      ['anomalies', 'results', range.startIso, range.endIso] as const,
    latestResults: (limit: number) => ['anomalies', 'results', 'latest', limit] as const,
  },
  features: {
    latest: (limit: number) => ['features', 'latest', limit] as const,
    range: (range: ResolvedRange, scenario?: string) =>
      ['features', 'range', range.startIso, range.endIso, scenario ?? 'all'] as const,
  },
  sensors: {
    all: ['sensors'] as const,
  },
  users: {
    all: ['users'] as const,
  },
  health: ['health'] as const,
};
