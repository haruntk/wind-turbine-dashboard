import { useMemo, useState } from 'react';
import { scaleLinear, scaleLog, scaleTime } from 'd3-scale';
import { area, line } from 'd3-shape';
import { useMeasure } from '@/shared/lib/useMeasure';
import { formatInstant, formatShort } from '@/shared/lib/time';
import { formatMeasure, formatRatio } from '@/shared/lib/format';

export interface ThresholdPoint {
  time: string;
  error: number;
  threshold: number;
  anomaly: boolean;
}

interface ThresholdChartProps {
  points: ThresholdPoint[];
  height?: number;
  ariaLabel: string;
}

const M = { top: 12, right: 16, bottom: 26, left: 56 };

/**
 * The console's primary visualization: reconstruction error vs. model
 * threshold over time. Where the error crosses the threshold, the gap is
 * filled with the HIGH severity tone — the "breach band".
 *
 * Reconstruction errors span several orders of magnitude in real data, so the
 * y-scale switches to log automatically when the dynamic range demands it.
 */
export function ThresholdChart({ points, height = 260, ariaLabel }: ThresholdChartProps) {
  const [containerRef, width] = useMeasure<HTMLDivElement>();
  const [hover, setHover] = useState<ThresholdPoint | null>(null);
  const [hoverX, setHoverX] = useState(0);
  const [tableOpen, setTableOpen] = useState(false);

  const sorted = useMemo(
    () => [...points].sort((a, b) => Date.parse(a.time) - Date.parse(b.time)),
    [points],
  );

  const chart = useMemo(() => {
    if (width === 0 || sorted.length === 0) return null;
    const innerW = width - M.left - M.right;
    const innerH = height - M.top - M.bottom;

    const times = sorted.map((p) => Date.parse(p.time));
    const values = sorted.flatMap((p) => [p.error, p.threshold]).filter((v) => Number.isFinite(v));
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);

    const x = scaleTime()
      .domain([Math.min(...times), Math.max(...times) + 1])
      .range([0, innerW]);

    const useLog = minVal > 0 && maxVal / minVal > 200;
    const y = useLog
      ? scaleLog()
          .domain([minVal * 0.8, maxVal * 1.2])
          .range([innerH, 0])
      : scaleLinear()
          .domain([Math.min(0, minVal), maxVal * 1.08])
          .nice()
          .range([innerH, 0]);

    const px = (p: ThresholdPoint) => x(Date.parse(p.time));
    const py = (v: number) => y(v);

    const errorLine = line<ThresholdPoint>()
      .x(px)
      .y((p) => py(p.error))(sorted);
    const thresholdLine = line<ThresholdPoint>()
      .x(px)
      .y((p) => py(p.threshold))(sorted);
    const breachArea = area<ThresholdPoint>()
      .x(px)
      .y0((p) => py(p.threshold))
      .y1((p) => py(Math.max(p.error, p.threshold)))
      .defined((p) => p.error > p.threshold)(sorted);

    const yTicks = y.ticks(5);
    const xTicks = x.ticks(Math.max(2, Math.min(6, Math.floor(innerW / 120))));

    return { innerW, innerH, x, y, errorLine, thresholdLine, breachArea, yTicks, xTicks, px, py };
  }, [sorted, width, height]);

  function onPointerMove(event: React.PointerEvent<SVGSVGElement>) {
    if (!chart || sorted.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const mx = event.clientX - rect.left - M.left;
    const target = chart.x.invert(mx).getTime();
    let nearest = sorted[0]!;
    let best = Infinity;
    for (const p of sorted) {
      const d = Math.abs(Date.parse(p.time) - target);
      if (d < best) {
        best = d;
        nearest = p;
      }
    }
    setHover(nearest);
    setHoverX(chart.px(nearest));
  }

  return (
    <div className="chart" ref={containerRef}>
      {chart && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={ariaLabel}
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHover(null)}
        >
          <g transform={`translate(${M.left},${M.top})`}>
            {chart.yTicks.map((t) => (
              <g key={t} transform={`translate(0,${chart.y(t)})`}>
                <line className="gridline" x1={0} x2={chart.innerW} />
                <text className="axis-label" x={-8} dy="0.32em" textAnchor="end">
                  {formatMeasure(t)}
                </text>
              </g>
            ))}
            {chart.xTicks.map((t) => (
              <text
                key={t.getTime()}
                className="axis-label"
                x={chart.x(t)}
                y={chart.innerH + 18}
                textAnchor="middle"
              >
                {formatShort(t.toISOString())}
              </text>
            ))}

            {chart.breachArea && (
              <path d={chart.breachArea} fill="var(--sev-high)" fillOpacity={0.2} />
            )}
            {chart.thresholdLine && (
              <path
                d={chart.thresholdLine}
                fill="none"
                stroke="var(--text-faint)"
                strokeWidth={1}
                strokeDasharray="5 4"
              />
            )}
            {chart.errorLine && (
              <path d={chart.errorLine} fill="none" stroke="var(--accent)" strokeWidth={1.5} />
            )}

            {sorted.map(
              (p) =>
                p.anomaly && (
                  <path
                    key={p.time}
                    d={`M ${chart.px(p)} ${chart.py(p.error) - 5} l 4.5 8 h -9 z`}
                    fill="var(--sev-high)"
                  >
                    <title>{`Anomaly at ${formatInstant(p.time)}`}</title>
                  </path>
                ),
            )}

            {hover && (
              <line
                x1={hoverX}
                x2={hoverX}
                y1={0}
                y2={chart.innerH}
                stroke="var(--border-strong)"
              />
            )}
          </g>
        </svg>
      )}

      {hover && chart && (
        <div
          className="chart__tooltip"
          style={{
            left: Math.min(Math.max(hoverX + M.left + 12, 0), Math.max(width - 190, 0)),
            top: M.top,
          }}
        >
          <div>{formatInstant(hover.time)}</div>
          <div>error {formatMeasure(hover.error)}</div>
          <div>thresh {formatMeasure(hover.threshold)}</div>
          <div>ratio {formatRatio(hover.error, hover.threshold)}</div>
        </div>
      )}

      {/* Rows mount only when expanded: the trace can be thousands of points,
          and rendering them all into a collapsed <details> was dead DOM that
          doubled the page's node count (docs/performance-audit.md, global §). */}
      <details className="chart-fallback" onToggle={(e) => setTableOpen(e.currentTarget.open)}>
        <summary>View as table</summary>
        {tableOpen && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col" className="num">
                    Error
                  </th>
                  <th scope="col" className="num">
                    Threshold
                  </th>
                  <th scope="col">Anomaly</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((p) => (
                  <tr key={p.time}>
                    <td className="mono">{formatInstant(p.time)}</td>
                    <td className="mono num">{formatMeasure(p.error)}</td>
                    <td className="mono num">{formatMeasure(p.threshold)}</td>
                    <td>{p.anomaly ? 'yes' : 'no'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </div>
  );
}
