import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArcGauge } from '@/shared/charts/ArcGauge';
import { type Severity } from '@/shared/api/schemas';
import { formatMeasure, formatPercent, formatRatio, ratioOf } from '@/shared/lib/format';
import { deriveTurbineHealth } from '@/shared/lib/health';
import { formatInstant, formatRelative, resolveRange } from '@/shared/lib/time';
import { useDocumentTitle } from '@/shared/lib/useDocumentTitle';
import { Turbine3D, type ZoneMarker } from '@/shared/three/Turbine3D';
import { Panel } from '@/shared/ui/Panel';
import { SeverityBadge, NominalBadge } from '@/shared/ui/SeverityBadge';
import { TelemetryBlock } from '@/shared/ui/TelemetryBlock';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/shared/ui/states';
import { useUiPrefs } from '@/shared/ui/prefs';
import { useTwinEvents, useTwinSensors, useTwinSummary } from './queries';

const ZONES: Array<{ id: string; label: string }> = [
  { id: 'NACELLE', label: 'NACELLE' },
  { id: 'BEARING', label: 'BEARING' },
  { id: 'TOWER', label: 'TOWER' },
  { id: 'SLOW', label: 'SLOW' },
];

const VERDICT_COPY: Record<string, string> = {
  nominal: 'Operating normally',
  elevated: 'Derated — anomalies present',
  critical: 'Critical — HIGH severity event',
  idle: 'Pipeline idle in window',
  unknown: 'State unavailable',
};

export function TwinPage() {
  useDocumentTitle('Digital Twin');
  const range = useUiPrefs((s) => s.range);
  const resolved = useMemo(() => resolveRange(range), [range]);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);

  const summary = useTwinSummary(resolved);
  const events = useTwinEvents(resolved);
  const sensors = useTwinSensors();

  const stats = summary.data?.modelStats;
  const severityCounts = useMemo(() => {
    const counts: Partial<Record<Severity, number>> = {};
    for (const s of summary.data?.anomalySummaries ?? []) counts[s.severity] = s.totalCount;
    return counts;
  }, [summary.data]);
  const health = deriveTurbineHealth(stats, severityCounts.HIGH ?? 0, summary.isError);

  const zoneCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of sensors.data ?? []) counts[s.windowGroup] = (counts[s.windowGroup] ?? 0) + 1;
    return counts;
  }, [sensors.data]);

  const zoneMarkers: ZoneMarker[] = useMemo(
    () => ZONES.map((z) => ({ ...z, count: zoneCounts[z.id] ?? 0 })),
    [zoneCounts],
  );

  const worstEvent = useMemo(() => {
    let worst: { ratio: number; severity: Severity } | null = null;
    for (const log of events.data ?? []) {
      const ratio = ratioOf(log.reconstructionError, log.threshold);
      if (ratio !== null && (!worst || ratio > worst.ratio)) {
        worst = { ratio, severity: log.severity };
      }
    }
    return worst;
  }, [events.data]);

  const zoneChannels = useMemo(() => {
    const all = sensors.data ?? [];
    return selectedZone ? all.filter((s) => s.windowGroup === selectedZone) : all;
  }, [sensors.data, selectedZone]);

  const rateTone =
    (severityCounts.HIGH ?? 0) > 0 ? 'high' : (stats?.anomalyCount ?? 0) > 0 ? 'medium' : 'ok';

  return (
    <div className="page">
      <div className="page__toolbar">
        <div>
          <h1 className="page__title">Digital Twin</h1>
          <p className="page__subtitle">
            Live operational replica · verdict and severity from the monitoring window (
            {resolved.label}) · sensor topology from the channel catalog
          </p>
        </div>
        {health === 'nominal' ? (
          <NominalBadge />
        ) : health === 'critical' ? (
          <SeverityBadge severity="HIGH" />
        ) : health === 'elevated' ? (
          <SeverityBadge severity="MEDIUM" />
        ) : null}
      </div>

      <div className="twin-grid">
        <Panel title="Asset view" code="01" flush className="twin-viz-panel">
          <div className="twin-viz">
            <Turbine3D
              health={health}
              zones={zoneMarkers}
              selectedZone={selectedZone}
              onZoneClick={(id) => setSelectedZone((cur) => (cur === id ? null : id))}
              caption="rotor state mirrors the monitoring verdict — markers show provisioned sensor zones"
            />
          </div>
        </Panel>

        <div className="twin-side">
          <Panel title="Operational state" code="02">
            {summary.isPending ? (
              <Skeleton height={170} />
            ) : summary.isError ? (
              <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
                  <ArcGauge
                    value={stats?.anomalyRate ?? 0}
                    display={stats ? formatPercent(stats.anomalyRate) : '—'}
                    label="anomaly rate"
                    tone={rateTone}
                  />
                  <div style={{ display: 'grid', gap: 'var(--sp-2)', flex: 1, minWidth: 120 }}>
                    <TelemetryBlock
                      label="State"
                      value={VERDICT_COPY[health] ?? '—'}
                      tone={rateTone === 'ok' ? 'ok' : rateTone}
                    />
                    <TelemetryBlock
                      label="Inferences"
                      value={stats ? String(stats.totalInferences) : '—'}
                      tone="accent"
                    />
                  </div>
                </div>
                <div className="detail-grid">
                  <TelemetryBlock
                    label="Worst breach"
                    value={
                      worstEvent
                        ? `${worstEvent.ratio >= 1000 ? worstEvent.ratio.toExponential(1) : worstEvent.ratio.toFixed(2)}×`
                        : '—'
                    }
                    tone={
                      worstEvent?.severity === 'HIGH' ? 'high' : worstEvent ? 'medium' : 'neutral'
                    }
                    note={worstEvent ? 'error ÷ threshold' : 'no events in window'}
                  />
                  <TelemetryBlock
                    label="Max error"
                    value={stats ? formatMeasure(stats.maxError) : '—'}
                  />
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Event ticker" code="03" flush>
            {events.isPending ? (
              <div style={{ padding: 16 }}>
                <SkeletonRows rows={4} height={30} />
              </div>
            ) : events.isError ? (
              <ErrorState error={events.error} onRetry={() => void events.refetch()} />
            ) : (events.data?.length ?? 0) === 0 ? (
              <EmptyState
                title="No anomaly events"
                hint="The window is clean — events appear here the moment the model flags one."
              />
            ) : (
              <ul className="ticker" aria-label="Recent anomaly events">
                {(events.data ?? []).slice(0, 8).map((log) => (
                  <li key={log.logId}>
                    <Link
                      to={`/anomalies/${log.logId}`}
                      className={`ticker__row ticker__row--${log.severity}`}
                    >
                      <SeverityBadge severity={log.severity} />
                      <span className="mono ticker__time" title={formatInstant(log.time)}>
                        {formatRelative(log.time)}
                      </span>
                      <span className="mono">
                        {formatRatio(log.reconstructionError, log.threshold)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Panel
        title={`Zone channels${selectedZone ? ` · ${selectedZone}` : ' · all zones'}`}
        code="04"
        flush
        actions={
          <span className="microlabel">
            provisioning only — the api carries no per-component health telemetry
          </span>
        }
      >
        {sensors.isPending ? (
          <div style={{ padding: 16 }}>
            <SkeletonRows rows={4} />
          </div>
        ) : sensors.isError ? (
          <ErrorState error={sensors.error} onRetry={() => void sensors.refetch()} />
        ) : zoneChannels.length === 0 ? (
          <EmptyState
            title={selectedZone ? `No channels in ${selectedZone}` : 'No sensors provisioned'}
            hint={
              selectedZone
                ? 'This window group has no channels in the catalog. Select another zone marker.'
                : 'Zone markers light up once the backend catalog lists sensor channels.'
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Channel</th>
                  <th scope="col">Type</th>
                  <th scope="col">Zone</th>
                  <th scope="col">Axis</th>
                  <th scope="col" className="num">
                    Sampling
                  </th>
                  <th scope="col" className="num">
                    Window
                  </th>
                  <th scope="col" className="num">
                    Features
                  </th>
                </tr>
              </thead>
              <tbody>
                {zoneChannels.map((s) => (
                  <tr key={s.sensorId}>
                    <td className="mono">{s.channelName}</td>
                    <td>{s.sensorType}</td>
                    <td className="mono">{s.windowGroup}</td>
                    <td className="mono">{s.axis ?? '—'}</td>
                    <td className="mono num">{formatMeasure(s.samplingFreqHz)} Hz</td>
                    <td className="mono num">{formatMeasure(s.windowSeconds)} s</td>
                    <td className="mono num">{s.featureCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
