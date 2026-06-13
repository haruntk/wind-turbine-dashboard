import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { qk } from '@/shared/api/queryKeys';
import { anomalyResultSchema } from '@/shared/api/schemas';
import { type ResolvedRange } from '@/shared/lib/time';

// `enabled` gates the inactive window mode so only the visible one fetches —
// the range payload is unbounded (docs/performance-audit.md F2).
export function useResultsByRange(range: ResolvedRange, enabled = true) {
  return useQuery({
    queryKey: qk.anomalies.results(range),
    queryFn: ({ signal }) =>
      api.get(
        `/api/anomalies/results?start=${encodeURIComponent(range.startIso)}&end=${encodeURIComponent(range.endIso)}`,
        z.array(anomalyResultSchema),
        signal,
      ),
    staleTime: 30_000,
    enabled,
  });
}

export function useLatestResults(limit: number, enabled = true) {
  return useQuery({
    queryKey: qk.anomalies.latestResults(limit),
    queryFn: ({ signal }) =>
      api.get(`/api/anomalies/results/latest?limit=${limit}`, z.array(anomalyResultSchema), signal),
    staleTime: 30_000,
    enabled,
  });
}
