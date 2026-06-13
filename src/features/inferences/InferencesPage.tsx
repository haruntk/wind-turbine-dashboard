import { memo, useMemo, useState } from 'react';
import { ThresholdChart } from '@/shared/charts/ThresholdChart';
import { formatMeasure, formatRatio } from '@/shared/lib/format';
import { formatInstant, resolveRange } from '@/shared/lib/time';
import { useDocumentTitle } from '@/shared/lib/useDocumentTitle';
import { Panel } from '@/shared/ui/Panel';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { SeverityBadge, NominalBadge } from '@/shared/ui/SeverityBadge';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/shared/ui/states';
import { useVirtualRows } from '@/shared/ui/useVirtualRows';
import { useUiPrefs } from '@/shared/ui/prefs';
import { RATIO_HIGH, RATIO_MEDIUM } from '@/shared/config';
import { type AnomalyResult } from '@/shared/api/schemas';
import { useLatestResults, useResultsByRange } from './queries';

const MODE_OPTIONS = [
  { value: 'range', label: 'Time range' },
  { value: 'latest', label: 'Latest 100' },
] as const;

function severityOf(result: AnomalyResult) {
  if (!result.anomaly) return null;
  const ratio = result.threshold > 0 ? result.reconstructionError / result.threshold : Infinity;
  if (ratio >= RATIO_HIGH) return 'HIGH' as const;
  if (ratio >= RATIO_MEDIUM) return 'MEDIUM' as const;
  return 'LOW' as const;
}

export function InferencesPage() {
  useDocumentTitle('Model inferences');
  const range = useUiPrefs((s) => s.range);
  const resolved = useMemo(() => resolveRange(range), [range]);
  const [mode, setMode] = useState<'range' | 'latest'>('range');

  const byRange = useResultsByRange(resolved, mode === 'range');
  const latest = useLatestResults(100, mode === 'latest');
  const query = mode === 'range' ? byRange : latest;

  const data = useMemo(
    () => [...(query.data ?? [])].sort((a, b) => Date.parse(b.time) - Date.parse(a.time)),
    [query.data],
  );

  return (
    <div className="page">
      <div className="page__toolbar">
        <div>
          <h1 className="page__title">Model inferences</h1>
          <p className="page__subtitle">
            Every LSTM autoencoder evaluation — normal and anomalous ·{' '}
            {mode === 'range' ? resolved.label : 'most recent 100'}
          </p>
        </div>
        <SegmentedControl
          options={MODE_OPTIONS}
          value={mode}
          onChange={setMode}
          ariaLabel="Inference window mode"
        />
      </div>

      <Panel title="Error vs threshold" code="01">
        {query.isPending ? (
          <Skeleton height={280} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : data.length === 0 ? (
          <EmptyState
            title="No inferences"
            hint="The pipeline stored no model results for this selection."
          />
        ) : (
          <ThresholdChart
            points={data.map((r) => ({
              time: r.time,
              error: r.reconstructionError,
              threshold: r.threshold,
              anomaly: r.anomaly,
            }))}
            height={280}
            ariaLabel="Reconstruction error and threshold for the selected inferences"
          />
        )}
      </Panel>

      <Panel
        title={`Inference table${data.length ? ` · ${data.length} rows` : ''}`}
        code="02"
        flush
      >
        {query.isPending ? (
          <div style={{ padding: 16 }}>
            <SkeletonRows rows={6} />
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : data.length === 0 ? (
          <EmptyState title="Nothing to list" />
        ) : (
          <InferenceTable rows={data} />
        )}
      </Panel>
    </div>
  );
}

const ROW_ESTIMATE = 41; // 40px compact row + border

/**
 * Virtualized inference grid. The range endpoint is uncapped, so dense windows
 * return thousands of rows; without windowing a 2 k-row range froze the main
 * thread ~1.5 s on a mid-range machine (docs/performance-audit.md, global §).
 * memo keeps the body off the page's render path when only the toolbar changes.
 */
const InferenceTable = memo(function InferenceTable({ rows }: { rows: AnomalyResult[] }) {
  const { bodyRef, items, padTop, padBottom, measureElement } = useVirtualRows(
    rows.length,
    ROW_ESTIMATE,
  );

  return (
    <div className="table-wrap">
      <table className="table" style={{ tableLayout: 'fixed' }}>
        <thead>
          <tr>
            <th scope="col" style={{ width: 190 }}>
              Time
            </th>
            <th scope="col" style={{ width: 120 }}>
              Verdict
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
            <th scope="col" style={{ width: 140 }}>
              Model
            </th>
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {padTop > 0 && <tr aria-hidden="true" style={{ height: padTop }} />}
          {items.map((item) => {
            const r = rows[item.index];
            if (!r) return null;
            const sev = severityOf(r);
            return (
              <tr key={r.time} data-index={item.index} ref={measureElement}>
                <td className="mono">{formatInstant(r.time)}</td>
                <td>{sev ? <SeverityBadge severity={sev} /> : <NominalBadge label="NORMAL" />}</td>
                <td className="mono num">{formatMeasure(r.reconstructionError)}</td>
                <td className="mono num">{formatMeasure(r.threshold)}</td>
                <td className="mono num">{formatRatio(r.reconstructionError, r.threshold)}</td>
                <td className="mono">{r.modelVersion ?? '—'}</td>
              </tr>
            );
          })}
          {padBottom > 0 && <tr aria-hidden="true" style={{ height: padBottom }} />}
        </tbody>
      </table>
    </div>
  );
});
