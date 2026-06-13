interface StatProps {
  label: string;
  value: string;
  unit?: string;
  tone?: 'default' | 'ok' | 'high';
}

export function Stat({ label, value, unit, tone = 'default' }: StatProps) {
  const color = tone === 'ok' ? 'var(--ok)' : tone === 'high' ? 'var(--sev-high)' : 'var(--text)';
  return (
    <div className="stat">
      <span className="microlabel">{label}</span>
      <span className="stat__value" style={{ color }}>
        {value}
        {unit && <span className="stat__unit">{unit}</span>}
      </span>
    </div>
  );
}
