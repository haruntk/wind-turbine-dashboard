import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { qk } from '@/shared/api/queryKeys';
import { anomalyLogSchema, dashboardSummarySchema, sensorSchema } from '@/shared/api/schemas';
import { type ResolvedRange } from '@/shared/lib/time';

/**
 * The twin reuses the same query keys as the overview/sensors features, so
 * React Query serves both screens from one cache entry.
 */
export function useTwinSummary(range: ResolvedRange) {
  return useQuery({
    queryKey: qk.dashboard.summary(range),
    queryFn: ({ signal }) =>
      api.get(
        `/api/dashboard/summary?start=${encodeURIComponent(range.startIso)}&end=${encodeURIComponent(range.endIso)}`,
        dashboardSummarySchema,
        signal,
      ),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useTwinEvents(range: ResolvedRange) {
  return useQuery({
    queryKey: qk.anomalies.logs({ startIso: range.startIso, endIso: range.endIso }),
    queryFn: ({ signal }) =>
      api.get(
        `/api/anomalies/logs?start=${encodeURIComponent(range.startIso)}&end=${encodeURIComponent(range.endIso)}`,
        z.array(anomalyLogSchema),
        signal,
      ),
    staleTime: 30_000,
  });
}

export function useTwinSensors() {
  return useQuery({
    queryKey: qk.sensors.all,
    queryFn: ({ signal }) => api.get('/api/sensors', z.array(sensorSchema), signal),
    staleTime: 30 * 60_000,
  });
}
