import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { qk } from '@/shared/api/queryKeys';
import { anomalyLogSchema, anomalyResultSchema, type Severity } from '@/shared/api/schemas';

export interface LogFilter {
  severity?: Severity | undefined;
  startIso?: string | undefined;
  endIso?: string | undefined;
}

function logsPath(filter: LogFilter): string {
  const params = new URLSearchParams();
  if (filter.severity) params.set('severity', filter.severity);
  if (filter.startIso) params.set('start', filter.startIso);
  if (filter.endIso) params.set('end', filter.endIso);
  const qs = params.toString();
  return `/api/anomalies/logs${qs ? `?${qs}` : ''}`;
}

export function useAnomalyLogs(filter: LogFilter) {
  return useQuery({
    queryKey: qk.anomalies.logs(filter),
    queryFn: ({ signal }) => api.get(logsPath(filter), z.array(anomalyLogSchema), signal),
    staleTime: 30_000,
  });
}

export function useAnomalyLog(id: number) {
  return useQuery({
    queryKey: qk.anomalies.log(id),
    queryFn: ({ signal }) => api.get(`/api/anomalies/logs/${id}`, anomalyLogSchema, signal),
    staleTime: 60_000,
  });
}

/**
 * Inference context around an event (±6 h) — OPERATOR+ only; the detail view
 * enables this only when the session role allows it.
 */
export function useEventContext(timeIso: string | undefined, enabled: boolean) {
  const center = timeIso ? Date.parse(timeIso) : 0;
  const startIso = new Date(center - 6 * 3_600_000).toISOString();
  const endIso = new Date(center + 6 * 3_600_000).toISOString();
  return useQuery({
    queryKey: ['anomalies', 'context', timeIso],
    queryFn: ({ signal }) =>
      api.get(
        `/api/anomalies/results?start=${encodeURIComponent(startIso)}&end=${encodeURIComponent(endIso)}`,
        z.array(anomalyResultSchema),
        signal,
      ),
    staleTime: 60_000,
    enabled: enabled && Boolean(timeIso),
  });
}
