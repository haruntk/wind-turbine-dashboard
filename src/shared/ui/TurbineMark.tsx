/** Bespoke brand glyph — a three-blade rotor drawn with hairline strokes. */
export function TurbineMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <g stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" fill="none">
        <path d="M16 15.4 L16 3.5" />
        <path d="M16.5 16.3 L27.2 22.4" />
        <path d="M15.5 16.3 L4.8 22.4" />
      </g>
      <circle cx="16" cy="16" r="2.2" fill="none" stroke="var(--accent)" strokeWidth="1.6" />
      <path
        d="M14.8 18 L13.4 29 H 18.6 L17.2 18"
        fill="none"
        stroke="var(--text-faint)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
