import { useMemo } from 'react';
import { arc, pie } from 'd3-shape';
import { type Severity } from '@/shared/api/schemas';
import { formatCount } from '@/shared/lib/format';

interface StatusRingProps {
  counts: Partial<Record<Severity, number>>;
  size?: number;
  label?: string;
}

const SEVERITY_ORDER: Severity[] = ['HIGH', 'MEDIUM', 'LOW'];
const COLOR: Record<Severity, string> = {
  LOW: 'var(--sev-low)',
  MEDIUM: 'var(--sev-medium)',
  HIGH: 'var(--sev-high)',
};

/**
 * Turbine status ring — the anti-progress-bar. A segmented ring showing the
 * severity mix of anomaly events in the active window; renders as a calm,
 * unbroken nominal ring when the window is clean.
 */
export function StatusRing({ counts, size = 180, label = 'anomalies' }: StatusRingProps) {
  const total = SEVERITY_ORDER.reduce((sum, s) => sum + (counts[s] ?? 0), 0);
  const radius = size / 2;
  const thickness = 12;

  const segments = useMemo(() => {
    if (total === 0) return [];
    const entries = SEVERITY_ORDER.filter((s) => (counts[s] ?? 0) > 0).map((s) => ({
      severity: s,
      count: counts[s] ?? 0,
    }));
    const layout = pie<{ severity: Severity; count: number }>()
      .value((d) => d.count)
      .sort(null)
      .padAngle(0.04)(entries);
    const gen = arc<(typeof layout)[number]>()
      .innerRadius(radius - thickness)
      .outerRadius(radius)
      .cornerRadius(1);
    return layout.map((seg) => ({
      severity: seg.data.severity,
      count: seg.data.count,
      path: gen(seg) ?? '',
    }));
  }, [counts, total, radius]);

  const description =
    total === 0
      ? 'No anomalies in window'
      : SEVERITY_ORDER.filter((s) => (counts[s] ?? 0) > 0)
          .map((s) => `${counts[s]} ${s}`)
          .join(', ');

  return (
    <svg
      width={size}
      height={size}
      role="img"
      aria-label={`${formatCount(total)} ${label}: ${description}`}
    >
      <g transform={`translate(${radius},${radius})`}>
        {/* instrument tick ring — static reference scale behind the data */}
        <g aria-hidden="true">
          {Array.from({ length: 48 }, (_, i) => {
            const angle = (i / 48) * 2 * Math.PI;
            const r0 = radius - thickness - 6;
            const r1 = radius - thickness - (i % 12 === 0 ? 12 : 9);
            return (
              <line
                key={i}
                x1={Math.cos(angle) * r0}
                y1={Math.sin(angle) * r0}
                x2={Math.cos(angle) * r1}
                y2={Math.sin(angle) * r1}
                stroke="var(--border)"
                strokeWidth={1}
              />
            );
          })}
        </g>
        {total === 0 ? (
          <circle
            r={radius - thickness / 2}
            fill="none"
            stroke="var(--ok)"
            strokeOpacity={0.6}
            strokeWidth={thickness / 2}
          />
        ) : (
          segments.map((seg) => (
            <path key={seg.severity} d={seg.path} fill={COLOR[seg.severity]}>
              <title>{`${seg.severity}: ${formatCount(seg.count)}`}</title>
            </path>
          ))
        )}
        <text
          className="ring-center-value"
          textAnchor="middle"
          dy="0.05em"
          fontSize={size / 4.5}
          fill={total === 0 ? 'var(--ok)' : 'var(--text)'}
        >
          {formatCount(total)}
        </text>
        <text className="ring-center-label" textAnchor="middle" y={size / 6}>
          {label}
        </text>
      </g>
    </svg>
  );
}
