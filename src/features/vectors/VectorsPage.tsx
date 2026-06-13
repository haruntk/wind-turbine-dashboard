import { memo, useMemo, useState } from 'react';
import { type FeatureVector } from '@/shared/api/schemas';
import { HeatStrip } from '@/shared/charts/HeatStrip';
import { formatInstant, resolveRange } from '@/shared/lib/time';
import { useDocumentTitle } from '@/shared/lib/useDocumentTitle';
import { Panel } from '@/shared/ui/Panel';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import { useVirtualRows } from '@/shared/ui/useVirtualRows';
import { useUiPrefs } from '@/shared/ui/prefs';
import { useLatestVectors, useVectorsByRange } from './queries';

const MODE_OPTIONS = [
  { value: 'latest', label: 'Latest 50' },
  { value: 'range', label: 'Time range' },
] as const;

export function VectorsPage() {
  useDocumentTitle('Feature vectors');
  const range = useUiPrefs((s) => s.range);
  const resolved = useMemo(() => resolveRange(range), [range]);
  const [mode, setMode] = useState<'latest' | 'range'>('latest');
  const [scenario, setScenario] = useState('');
  const [scenarioInput, setScenarioInput] = useState('');

  // only the active mode fetches — the range payload is unbounded and must not
  // download behind "Latest 50" (docs/performance-audit.md F2)
  const latest = useLatestVectors(50, mode === 'latest');
  const byRange = useVectorsByRange(resolved, scenario, mode === 'range');
  const query = mode === 'latest' ? latest : byRange;

  const vectors = query.data ?? [];

  return (
    <div className="page">
      <div className="page__toolbar">
        <div>
          <h1 className="page__title">Feature vectors</h1>
          <p className="page__subtitle">
            What the model saw — FFT feature windows rendered as heat strips ·{' '}
            {mode === 'latest' ? 'most recent 50' : resolved.label}
            {query.data ? ` · ${vectors.length} windows` : ''}
          </p>
        </div>
        <div className="filters">
          {mode === 'range' && (
            <form
              className="field"
              onSubmit={(e) => {
                e.preventDefault();
                setScenario(scenarioInput.trim());
              }}
            >
              <label className="field__label" htmlFor="scenario-filter">
                Scenario label
              </label>
              <input
                id="scenario-filter"
                className="field__input"
                value={scenarioInput}
                onChange={(e) => setScenarioInput(e.target.value)}
                onBlur={() => setScenario(scenarioInput.trim())}
                placeholder="e.g. normal"
              />
            </form>
          )}
          <SegmentedControl
            options={MODE_OPTIONS}
            value={mode}
            onChange={setMode}
            ariaLabel="Vector window mode"
          />
        </div>
      </div>

      <Panel flush>
        {query.isPending ? (
          <div style={{ padding: 16 }}>
            <SkeletonRows rows={8} height={30} />
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : vectors.length === 0 ? (
          <EmptyState
            title="No feature vectors"
            hint={
              scenario
                ? `Nothing labeled “${scenario}” in this window. Clear the scenario filter or widen the range.`
                : 'The pipeline stored no feature vectors for this selection.'
            }
          />
        ) : (
          <VectorsTable vectors={vectors} />
        )}
      </Panel>
    </div>
  );
}

const ROW_ESTIMATE = 61; // measured row height (strip cell) + border

/**
 * Windowed vector table. The range endpoint has no row cap, so only visible
 * rows enter the DOM; spacer rows keep real <table> semantics for a11y.
 * memo: typing in the scenario filter re-renders the page — the table's props
 * don't change until a query resolves, so it skips those renders entirely
 * (docs/performance-audit.md F3/F4).
 */
const VectorsTable = memo(function VectorsTable({ vectors }: { vectors: FeatureVector[] }) {
  const { bodyRef, items, padTop, padBottom, measureElement } = useVirtualRows(
    vectors.length,
    ROW_ESTIMATE,
  );

  return (
    <div className="table-wrap">
      <table className="table" style={{ tableLayout: 'fixed' }}>
        <caption className="visually-hidden">Feature vectors with per-window heat strips</caption>
        <thead>
          <tr>
            <th scope="col" style={{ width: 190 }}>
              Time
            </th>
            <th scope="col" style={{ width: 110 }}>
              Scenario
            </th>
            <th scope="col" style={{ width: 70 }} className="num">
              Dim
            </th>
            <th scope="col">Vector</th>
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {padTop > 0 && <tr aria-hidden="true" style={{ height: padTop }} />}
          {items.map((item) => {
            const v = vectors[item.index];
            if (!v) return null;
            const values = v.features ?? [];
            return (
              <tr key={v.time} data-index={item.index} ref={measureElement}>
                <td className="mono">{formatInstant(v.time)}</td>
                <td className="mono">{v.scenarioLabel ?? '—'}</td>
                <td className="mono num">{values.length}</td>
                <td>
                  <HeatStrip
                    values={values}
                    ariaLabel={`Feature vector at ${formatInstant(v.time)}, ${values.length} dimensions`}
                  />
                </td>
              </tr>
            );
          })}
          {padBottom > 0 && <tr aria-hidden="true" style={{ height: padBottom }} />}
        </tbody>
      </table>
    </div>
  );
});
