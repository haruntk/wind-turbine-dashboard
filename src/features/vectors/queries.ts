import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { qk } from '@/shared/api/queryKeys';
import { featureVectorSchema } from '@/shared/api/schemas';
import { type ResolvedRange } from '@/shared/lib/time';

// `enabled` gates the inactive window mode: the range payload is unbounded
// (multi-MB at realistic shapes), so it must not download behind "Latest 50"
// (docs/performance-audit.md F2).
export function useLatestVectors(limit: number, enabled = true) {
  return useQuery({
    queryKey: qk.features.latest(limit),
    queryFn: ({ signal }) =>
      api.get(`/api/features/latest?limit=${limit}`, z.array(featureVectorSchema), signal),
    staleTime: 60_000,
    enabled,
  });
}

export function useVectorsByRange(range: ResolvedRange, scenario: string, enabled = true) {
  const params = new URLSearchParams({ start: range.startIso, end: range.endIso });
  if (scenario) params.set('scenario', scenario);
  return useQuery({
    queryKey: qk.features.range(range, scenario || undefined),
    queryFn: ({ signal }) =>
      api.get(`/api/features?${params.toString()}`, z.array(featureVectorSchema), signal),
    staleTime: 60_000,
    enabled,
  });
}
