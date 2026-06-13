import { useMemo } from 'react';
import { Link } from 'react-router';
import { StatusRing } from '@/shared/charts/StatusRing';
import { ThresholdChart, type ThresholdPoint } from '@/shared/charts/ThresholdChart';
import { WindField } from '@/shared/charts/WindField';
import { type Severity } from '@/shared/api/schemas';
import { hasRole, useSession } from '@/shared/auth/session';
import { formatCount, formatMeasure, formatPercent } from '@/shared/lib/format';
import { deriveTurbineHealth } from '@/shared/lib/health';
import { formatInstant, formatRelative, resolveRange } from '@/shared/lib/time';
import { useDocumentTitle } from '@/shared/lib/useDocumentTitle';
import { Turbine3D } from '@/shared/three/Turbine3D';
import { Panel } from '@/shared/ui/Panel';
import { SeverityBadge, NominalBadge } from '@/shared/ui/SeverityBadge';
import { TelemetryBlock } from '@/shared/ui/TelemetryBlock';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/shared/ui/states';
import { useUiPrefs } from '@/shared/ui/prefs';
import { useDashboardSummary, useLogsTrace, useResultsTrace } from './queries';

export function OverviewPage() {
  useDocumentTitle('Overview');
  const session = useSession((s) => s.session);
  const operator = hasRole(session, 'operator');
  const range = useUiPrefs((s) => s.range);
  const resolved = useMemo(() => resolveRange(range), [range]);

  const summary = useDashboardSummary(resolved);
  const results = useResultsTrace(resolved, operator);
  const logs = useLogsTrace(resolved, !operator);

  const stats = summary.data?.modelStats;
  const severityCounts = useMemo(() => {
    const counts: Partial<Record<Severity, number>> = {};
    for (const s of summary.data?.anomalySummaries ?? []) counts[s.severity] = s.totalCount;
    return counts;
  }, [summary.data]);

  const anomalies = stats?.anomalyCount ?? 0;
  const highCount = severityCounts.HIGH ?? 0;
  const agitation = stats ? Math.min(1, stats.anomalyRate * 2) : 0;
  const health = deriveTurbineHealth(stats, highCount, summary.isError);
  const rateTone = highCount > 0 ? 'high' : anomalies > 0 ? 'medium' : 'ok';

  const tracePoints: ThresholdPoint[] = useMemo(() => {
    if (operator) {
      return (results.data ?? []).map((r) => ({
        time: r.time,
        error: r.reconstructionError,
        threshold: r.threshold,
        anomaly: r.anomaly,
      }));
    }
    return (logs.data ?? []).map((l) => ({
      time: l.time,
      error: l.reconstructionError,
      threshold: l.threshold,
      anomaly: true,
    }));
  }, [operator, results.data, logs.data]);

  return (
    <div className="page">
      <section className="hero" aria-label="Machine state">
        <div className="hero__atmosphere" aria-hidden="true">
          <WindField agitation={agitation} />
        </div>
        <div className="hero__content">
          <span className="microlabel">Machine state · {resolved.label}</span>
          {summary.isPending ? (
            <Skeleton height={40} width="280px" />
          ) : summary.isError ? (
            <div className="hero__verdict">Unknown</div>
          ) : anomalies === 0 ? (
            <div className="hero__verdict" style={{ color: 'var(--ok)' }}>
              Nominal <NominalBadge />
            </div>
          ) : (
            <div
              className="hero__verdict"
              style={{ color: highCount > 0 ? 'var(--sev-high)' : 'var(--sev-medium)' }}
            >
              Attention{' '}
              {highCount > 0 ? (
                <SeverityBadge severity="HIGH" />
              ) : (
                <SeverityBadge severity="MEDIUM" />
              )}
            </div>
          )}
          <p className="page__subtitle">
            {summary.isError
              ? 'Dashboard statistics are unavailable right now.'
              : stats && stats.totalInferences === 0
                ? 'No model inferences in this window — the pipeline may be idle. Try a wider range.'
                : `${formatCount(anomalies)} anomalous of ${formatCount(stats?.totalInferences ?? 0)} inferences.`}
          </p>
          <div className="hero__telemetry">
            <TelemetryBlock
              label="Anomaly rate"
              value={stats ? formatPercent(stats.anomalyRate) : '—'}
              tone={rateTone}
            />
            <TelemetryBlock
              label="Inferences"
              value={stats ? formatCount(stats.totalInferences) : '—'}
              tone="accent"
            />
            <TelemetryBlock label="Avg error" value={stats ? formatMeasure(stats.avgError) : '—'} />
            <TelemetryBlock label="Max error" value={stats ? formatMeasure(stats.maxError) : '—'} />
          </div>
        </div>
        <div className="hero__viz">
          <Turbine3D
            health={health}
            caption="rotor state mirrors the monitoring verdict — not measured rpm"
          />
        </div>
      </section>

      <div className="grid grid--overview">
        <Panel title="Severity mix" code="01">
          {summary.isPending ? (
            <Skeleton height={200} />
          ) : summary.isError ? (
            <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
          ) : (
            <div
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}
            >
              <StatusRing counts={severityCounts} />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                {(summary.data?.anomalySummaries ?? []).map((s) => (
                  <SeverityBadge key={s.severity} severity={s.severity} />
                ))}
                {anomalies === 0 && <NominalBadge label="CLEAN WINDOW" />}
              </div>
            </div>
          )}
        </Panel>

        <Panel
          title={operator ? 'Reconstruction error vs threshold' : 'Anomaly events in window'}
          code="02"
          actions={
            <div className="legend" aria-hidden="true">
              <span className="legend__item">
                <span className="legend__swatch" /> error
              </span>
              <span className="legend__item">
                <span className="legend__swatch legend__swatch--dashed" /> threshold
              </span>
              <span className="legend__item">
                <span className="legend__swatch legend__swatch--breach" /> breach
              </span>
            </div>
          }
        >
          {operator ? (
            results.isPending ? (
              <Skeleton height={260} />
            ) : results.isError ? (
              <ErrorState error={results.error} onRetry={() => void results.refetch()} />
            ) : tracePoints.length === 0 ? (
              <EmptyState
                title="No inferences in this window"
                hint="The model produced no results in the selected range. Widen the time range from the top bar."
              />
            ) : (
              <ThresholdChart
                points={tracePoints}
                ariaLabel="Reconstruction error and threshold over the selected time range"
              />
            )
          ) : logs.isPending ? (
            <Skeleton height={260} />
          ) : logs.isError ? (
            <ErrorState error={logs.error} onRetry={() => void logs.refetch()} />
          ) : tracePoints.length === 0 ? (
            <EmptyState
              title="No anomaly events in this window"
              hint="Nothing crossed the model threshold in the selected range."
            />
          ) : (
            <ThresholdChart
              points={tracePoints}
              ariaLabel="Anomaly events over the selected time range"
            />
          )}
        </Panel>
      </div>

      <Panel
        title="Latest anomaly events"
        code="03"
        actions={
          <Link to="/anomalies" style={{ fontSize: '0.8125rem' }}>
            Open event log →
          </Link>
        }
        flush
      >
        <RecentEvents />
      </Panel>
    </div>
  );
}

function RecentEvents() {
  const range = useUiPrefs((s) => s.range);
  const resolved = useMemo(() => resolveRange(range), [range]);
  const logs = useLogsTrace(resolved, true);

  if (logs.isPending)
    return (
      <div style={{ padding: 16 }}>
        <SkeletonRows rows={3} />
      </div>
    );
  if (logs.isError) return <ErrorState error={logs.error} onRetry={() => void logs.refetch()} />;
  const rows = (logs.data ?? []).slice(0, 6);
  if (rows.length === 0)
    return (
      <EmptyState
        title="No anomaly events in this window"
        hint="When the model flags a window, the event appears here with its severity."
      />
    );

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Severity</th>
            <th scope="col">Time</th>
            <th scope="col" className="num">
              Error
            </th>
            <th scope="col" className="num">
              Threshold
            </th>
            <th scope="col">Age</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((log) => (
            <tr key={log.logId}>
              <td>
                <Link to={`/anomalies/${log.logId}`} aria-label={`Open event ${log.logId}`}>
                  <SeverityBadge severity={log.severity} />
                </Link>
              </td>
              <td className="mono">{formatInstant(log.time)}</td>
              <td className="mono num">{formatMeasure(log.reconstructionError)}</td>
              <td className="mono num">{formatMeasure(log.threshold)}</td>
              <td className="mono">{formatRelative(log.time)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
