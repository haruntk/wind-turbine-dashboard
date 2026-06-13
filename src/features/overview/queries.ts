import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { qk } from '@/shared/api/queryKeys';
import {
  anomalyLogSchema,
  anomalyResultSchema,
  dashboardSummarySchema,
} from '@/shared/api/schemas';
import { type ResolvedRange } from '@/shared/lib/time';

export function useDashboardSummary(range: ResolvedRange) {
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

/** OPERATOR+ — error/threshold trace for the overview chart. */
export function useResultsTrace(range: ResolvedRange, enabled: boolean) {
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

/** VIEWER fallback for the overview timeline: anomaly events only. */
export function useLogsTrace(range: ResolvedRange, enabled: boolean) {
  return useQuery({
    queryKey: qk.anomalies.logs({ startIso: range.startIso, endIso: range.endIso }),
    queryFn: ({ signal }) =>
      api.get(
        `/api/anomalies/logs?start=${encodeURIComponent(range.startIso)}&end=${encodeURIComponent(range.endIso)}`,
        z.array(anomalyLogSchema),
        signal,
      ),
    staleTime: 30_000,
    enabled,
  });
}
