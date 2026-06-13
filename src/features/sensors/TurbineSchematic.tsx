interface TurbineSchematicProps {
  /** Channel counts per FFT window group (from the live sensor catalog). */
  counts: Record<string, number>;
  selected: string | null;
  onSelect: (group: string | null) => void;
}

interface Zone {
  group: 'NACELLE' | 'BEARING' | 'TOWER' | 'SLOW';
  label: string;
  cx: number;
  cy: number;
}

const ZONES: Zone[] = [
  { group: 'BEARING', label: 'Main bearing', cx: 96, cy: 56 },
  { group: 'NACELLE', label: 'Nacelle', cx: 132, cy: 52 },
  { group: 'TOWER', label: 'Tower', cx: 120, cy: 150 },
  { group: 'SLOW', label: 'Slow channels', cx: 40, cy: 170 },
];

/**
 * Schematic side-view of the instrumented turbine. Zones map 1:1 to the
 * backend's FFT window groups; each zone shows how many sensor channels are
 * provisioned there. This is a data diagram, not an illustration — it renders
 * only what the /api/sensors catalog actually contains.
 */
export function TurbineSchematic({ counts, selected, onSelect }: TurbineSchematicProps) {
  const zoneColor = (group: string) =>
    (counts[group] ?? 0) > 0 ? 'var(--accent)' : 'var(--text-faint)';

  return (
    <svg
      viewBox="0 0 220 210"
      role="group"
      aria-label="Turbine sensor placement schematic"
      style={{ width: '100%', maxWidth: 340, display: 'block', margin: '0 auto' }}
    >
      {/* ground */}
      <line x1="10" y1="196" x2="210" y2="196" stroke="var(--border-strong)" strokeWidth="1" />
      {/* tower */}
      <path
        d="M114 196 L118 78 H126 L130 196 Z"
        fill="none"
        stroke="var(--text-dim)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* nacelle housing */}
      <rect
        x="104"
        y="44"
        width="46"
        height="20"
        rx="3"
        fill="none"
        stroke="var(--text-dim)"
        strokeWidth="1.4"
      />
      {/* hub + blades */}
      <circle cx="100" cy="54" r="5" fill="none" stroke="var(--text-dim)" strokeWidth="1.4" />
      <g stroke="var(--text-dim)" strokeWidth="1.4" strokeLinecap="round" fill="none">
        <path d="M100 49 L100 6" />
        <path d="M104 57 L141 80" />
        <path d="M96 57 L59 80" />
      </g>

      {ZONES.map((zone) => {
        const count = counts[zone.group] ?? 0;
        const active = selected === zone.group;
        return (
          <g
            key={zone.group}
            role="button"
            tabIndex={0}
            aria-pressed={active}
            aria-label={`${zone.label}: ${count} channel${count === 1 ? '' : 's'}`}
            style={{ cursor: 'pointer' }}
            onClick={() => onSelect(active ? null : zone.group)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(active ? null : zone.group);
              }
            }}
          >
            <circle
              cx={zone.cx}
              cy={zone.cy}
              r={11}
              fill={active ? 'var(--accent-soft)' : 'transparent'}
              stroke={zoneColor(zone.group)}
              strokeWidth={active ? 2 : 1.2}
            />
            <circle cx={zone.cx} cy={zone.cy} r={2.5} fill={zoneColor(zone.group)} />
            <text
              x={zone.cx}
              y={zone.cy + 26}
              textAnchor="middle"
              fontSize="8"
              fontFamily="var(--font-mono)"
              fill={active ? 'var(--accent)' : 'var(--text-faint)'}
            >
              {zone.label.toUpperCase()} · {count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
