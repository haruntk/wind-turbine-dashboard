import { RATIO_HIGH, RATIO_MEDIUM } from '@/shared/config';
import { formatRatio, ratioOf } from '@/shared/lib/format';

interface RatioGaugeProps {
  error: number;
  threshold: number;
}

/**
 * "How far past the line" — error as a multiple of the model threshold,
 * plotted against the severity classification bands (1.0 / 1.5× / 2.0×).
 */
export function RatioGauge({ error, threshold }: RatioGaugeProps) {
  const ratio = ratioOf(error, threshold);
  const max = Math.max(3, Math.min(ratio ?? 0, 12) * 1.15);
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;

  const color =
    ratio === null || ratio < RATIO_MEDIUM
      ? 'var(--sev-low)'
      : ratio < RATIO_HIGH
        ? 'var(--sev-medium)'
        : 'var(--sev-high)';

  return (
    <div role="img" aria-label={`Error is ${formatRatio(error, threshold)} the model threshold`}>
      <div
        style={{
          position: 'relative',
          height: 14,
          background: 'var(--bg-inset)',
          borderRadius: 'var(--radius)',
          border: '1px solid var(--border)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            insetBlock: 0,
            left: 0,
            width: ratio === null ? 0 : pct(Math.min(ratio, max)),
            background: color,
            opacity: 0.75,
          }}
        />
        {[
          { v: 1, label: 'threshold' },
          { v: RATIO_MEDIUM, label: 'medium' },
          { v: RATIO_HIGH, label: 'high' },
        ].map((mark) => (
          <div
            key={mark.v}
            title={`${mark.label} (${mark.v}×)`}
            style={{
              position: 'absolute',
              insetBlock: 0,
              left: pct(mark.v),
              width: 1,
              background: 'var(--text-dim)',
            }}
          />
        ))}
      </div>
      <div
        className="mono"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.6875rem',
          color: 'var(--text-faint)',
          marginTop: 4,
        }}
      >
        <span>0×</span>
        <span style={{ color }}>{formatRatio(error, threshold)} threshold</span>
        <span>{max.toFixed(1)}×</span>
      </div>
    </div>
  );
}
