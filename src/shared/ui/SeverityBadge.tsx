import { type Severity } from '@/shared/api/schemas';

/**
 * Severity is never color-only: each level has a fixed shape glyph
 * (▲ HIGH, ◆ MEDIUM, ● LOW) so the scale survives color-vision deficiency.
 */
const GLYPH: Record<Severity, string> = { LOW: '●', MEDIUM: '◆', HIGH: '▲' };

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className={`sev sev--${severity}`}>
      <span aria-hidden="true">{GLYPH[severity]}</span>
      {severity}
    </span>
  );
}

export function NominalBadge({ label = 'NOMINAL' }: { label?: string }) {
  return (
    <span className="sev sev--ok">
      <span aria-hidden="true">○</span>
      {label}
    </span>
  );
}
