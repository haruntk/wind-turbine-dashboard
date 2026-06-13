export type TelemetryTone = 'neutral' | 'ok' | 'medium' | 'high' | 'accent';

const TONE_COLOR: Record<TelemetryTone, string> = {
  neutral: 'var(--border-strong)',
  ok: 'var(--ok)',
  medium: 'var(--sev-medium)',
  high: 'var(--sev-high)',
  accent: 'var(--accent)',
};

interface TelemetryBlockProps {
  label: string;
  value: string;
  unit?: string;
  /** Severity tone rendered as the block's edge bar — instrument, not KPI card. */
  tone?: TelemetryTone;
  note?: string;
}

/**
 * Operational telemetry cell: micro label, tabular mono reading, tone edge.
 * The WindGuard replacement for generic KPI cards (windguard-evolution.md A3).
 */
export function TelemetryBlock({
  label,
  value,
  unit,
  tone = 'neutral',
  note,
}: TelemetryBlockProps) {
  return (
    <div className="telemetry" style={{ borderLeftColor: TONE_COLOR[tone] }}>
      <span className="microlabel">{label}</span>
      <span className="telemetry__value mono">
        {value}
        {unit && <span className="telemetry__unit">{unit}</span>}
      </span>
      {note && <span className="telemetry__note">{note}</span>}
    </div>
  );
}
