import { memo, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { type AnomalyLog, type Severity } from '@/shared/api/schemas';
import { formatMeasure, formatRatio } from '@/shared/lib/format';
import { formatInstant, formatRelative, resolveRange } from '@/shared/lib/time';
import { useDocumentTitle } from '@/shared/lib/useDocumentTitle';
import { Panel } from '@/shared/ui/Panel';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { SeverityBadge } from '@/shared/ui/SeverityBadge';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import { useVirtualRows } from '@/shared/ui/useVirtualRows';
import { useUiPrefs } from '@/shared/ui/prefs';
import { useAnomalyLogs } from './queries';

const SEVERITY_OPTIONS = [
  { value: 'ALL', label: 'All' },
  { value: 'LOW', label: '● Low' },
  { value: 'MEDIUM', label: '◆ Med' },
  { value: 'HIGH', label: '▲ High' },
] as const;

export function AnomaliesPage() {
  useDocumentTitle('Anomaly events');
  const navigate = useNavigate();
  const range = useUiPrefs((s) => s.range);
  const resolved = useMemo(() => resolveRange(range), [range]);
  const [severity, setSeverity] = useState<'ALL' | Severity>('ALL');

  const logs = useAnomalyLogs({
    severity: severity === 'ALL' ? undefined : severity,
    startIso: resolved.startIso,
    endIso: resolved.endIso,
  });

  return (
    <div className="page">
      <div className="page__toolbar">
        <div>
          <h1 className="page__title">Anomaly events</h1>
          <p className="page__subtitle">
            Threshold breaches recorded by the detection pipeline · {resolved.label}
          </p>
        </div>
        <SegmentedControl
          options={SEVERITY_OPTIONS}
          value={severity}
          onChange={(v) => setSeverity(v)}
          ariaLabel="Filter by severity"
        />
      </div>

      <Panel flush>
        {logs.isPending ? (
          <div style={{ padding: 16 }}>
            <SkeletonRows rows={6} />
          </div>
        ) : logs.isError ? (
          <ErrorState error={logs.error} onRetry={() => void logs.refetch()} />
        ) : logs.data.length === 0 ? (
          <EmptyState
            title="No events match"
            hint={
              severity === 'ALL'
                ? 'No anomaly events in the selected window. Widen the time range from the top bar.'
                : `No ${severity} events in the selected window. Try another severity or a wider range.`
            }
          />
        ) : (
          <EventTable logs={logs.data} onOpen={(id) => void navigate(`/anomalies/${id}`)} />
        )}
      </Panel>
    </div>
  );
}

const ROW_ESTIMATE = 41; // 40px compact row + border

/**
 * Virtualized event log. Anomaly logs are uncapped by the API; a heavily
 * faulting turbine over a wide window can return many breaches (~600 ms freeze
 * at 1 k rows on a throttled machine — docs/performance-audit.md, global §).
 */
const EventTable = memo(function EventTable({
  logs,
  onOpen,
}: {
  logs: AnomalyLog[];
  onOpen: (id: number) => void;
}) {
  const { bodyRef, items, padTop, padBottom, measureElement } = useVirtualRows(
    logs.length,
    ROW_ESTIMATE,
  );

  return (
    <div className="table-wrap">
      <table className="table" style={{ tableLayout: 'fixed' }}>
        <caption className="visually-hidden">
          Anomaly events, most recent first ({logs.length} rows)
        </caption>
        <thead>
          <tr>
            <th scope="col" style={{ width: 80 }}>
              ID
            </th>
            <th scope="col" style={{ width: 110 }}>
              Severity
            </th>
            <th scope="col" style={{ width: 190 }}>
              Event time
            </th>
            <th scope="col" className="num">
              Error
            </th>
            <th scope="col" className="num">
              Threshold
            </th>
            <th scope="col" className="num" style={{ width: 90 }}>
              Ratio
            </th>
            <th scope="col" style={{ width: 120 }}>
              Age
            </th>
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {padTop > 0 && <tr aria-hidden="true" style={{ height: padTop }} />}
          {items.map((item) => {
            const log = logs[item.index];
            if (!log) return null;
            return (
              <tr
                key={log.logId}
                data-index={item.index}
                ref={measureElement}
                className="row--link"
                tabIndex={0}
                onClick={() => onOpen(log.logId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onOpen(log.logId);
                }}
                aria-label={`Open anomaly event ${log.logId}`}
              >
                <td className="mono">#{log.logId}</td>
                <td>
                  <SeverityBadge severity={log.severity} />
                </td>
                <td className="mono">{formatInstant(log.time)}</td>
                <td className="mono num">{formatMeasure(log.reconstructionError)}</td>
                <td className="mono num">{formatMeasure(log.threshold)}</td>
                <td className="mono num">{formatRatio(log.reconstructionError, log.threshold)}</td>
                <td className="mono">{formatRelative(log.time)}</td>
              </tr>
            );
          })}
          {padBottom > 0 && <tr aria-hidden="true" style={{ height: padBottom }} />}
        </tbody>
      </table>
    </div>
  );
});
