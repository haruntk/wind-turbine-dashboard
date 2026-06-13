import { type TelemetryTone } from '@/shared/ui/TelemetryBlock';

interface ArcGaugeProps {
  /** 0..1 */
  value: number;
  label: string;
  /** Formatted reading shown in the center. */
  display: string;
  tone?: TelemetryTone;
  size?: number;
}

const TONE_COLOR: Record<TelemetryTone, string> = {
  neutral: 'var(--text-dim)',
  ok: 'var(--ok)',
  medium: 'var(--sev-medium)',
  high: 'var(--sev-high)',
  accent: 'var(--accent)',
};

const START = (-220 * Math.PI) / 180;
const END = (40 * Math.PI) / 180;

function polar(cx: number, cy: number, r: number, angle: number): [number, number] {
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

function arcPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const [x0, y0] = polar(cx, cy, r, from);
  const [x1, y1] = polar(cx, cy, r, to);
  const large = to - from > Math.PI ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/**
 * 260° instrument arc — the WindGuard alternative to a progress bar. Used for
 * bounded rates (e.g. anomaly rate), never for unbounded measures.
 */
export function ArcGauge({ value, label, display, tone = 'accent', size = 132 }: ArcGaugeProps) {
  const clamped = Math.min(1, Math.max(0, value));
  const c = size / 2;
  const r = c - 8;
  const valueEnd = START + (END - START) * clamped;

  return (
    <svg
      width={size}
      height={size * 0.82}
      viewBox={`0 0 ${size} ${size * 0.82}`}
      role="img"
      aria-label={`${label}: ${display}`}
    >
      <path d={arcPath(c, c, r, START, END)} fill="none" stroke="var(--border)" strokeWidth={4} />
      {clamped > 0 && (
        <path
          d={arcPath(c, c, r, START, Math.max(valueEnd, START + 0.02))}
          fill="none"
          stroke={TONE_COLOR[tone]}
          strokeWidth={4}
          strokeLinecap="round"
        />
      )}
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
        const angle = START + (END - START) * tick;
        const [x0, y0] = polar(c, c, r - 7, angle);
        const [x1, y1] = polar(c, c, r - 12, angle);
        return (
          <line
            key={tick}
            x1={x0}
            y1={y0}
            x2={x1}
            y2={y1}
            stroke="var(--text-faint)"
            strokeWidth={1}
          />
        );
      })}
      <text
        x={c}
        y={c + 2}
        textAnchor="middle"
        className="mono"
        fontSize={size / 6.4}
        fill={TONE_COLOR[tone]}
      >
        {display}
      </text>
      <text
        x={c}
        y={c + size / 7.5}
        textAnchor="middle"
        fontSize={size / 14}
        fill="var(--text-faint)"
        style={{ letterSpacing: '0.08em', textTransform: 'uppercase' }}
      >
        {label}
      </text>
    </svg>
  );
}
