# WindGuard Design System

A control-room visual language for turbine condition monitoring. Not a SaaS
template: the reference points are SCADA consoles, avionics PFDs, and met-office
charts — quiet, dense where it matters, alarmed only when the machine is.

## 1. Identity

- **Mood**: pre-dawn coastal sky. Deep blue-slate surfaces (dark mode is the
  _primary_ mode — monitoring rooms are dim), with air-cyan as the kinetic
  accent ("moving air"), and a strict severity scale that is the only place
  warm colors appear.
- **Shape**: 2px radii on data surfaces (instrument feel), hairline 1px borders
  instead of drop shadows; panels are "instrument clusters", not cards.
- **Signature elements**: status ring (segmented by severity), threshold-band
  charts, wind-drift ambient lines, feature heat-strips, schematic turbine.

## 2. Color tokens

Defined as CSS custom properties; semantic names, two themes.

### Core (dark / light)

| Token             | Dark        | Light       | Use                                 |
| ----------------- | ----------- | ----------- | ----------------------------------- |
| `--bg`            | `#0B1220`   | `#F4F6F8`   | app background                      |
| `--bg-raised`     | `#101A2D`   | `#FFFFFF`   | panels                              |
| `--bg-inset`      | `#0D1526`   | `#EAEEF2`   | wells, code, strips                 |
| `--border`        | `#1E2A40`   | `#D8DEE6`   | hairlines                           |
| `--border-strong` | `#2C3D5C`   | `#B9C2CE`   | focused/active panel edges          |
| `--text`          | `#E6EDF6`   | `#16202E`   | primary text                        |
| `--text-dim`      | `#8FA0B8`   | `#5A6878`   | secondary                           |
| `--text-faint`    | `#5C6B84`   | `#8C97A6`   | labels, units                       |
| `--accent`        | `#4FD1E0`   | `#0E7C8F`   | "air" cyan — interactive, live data |
| `--accent-soft`   | `#4FD1E022` | `#0E7C8F1A` | hover fills, chart areas            |
| `--ok`            | `#3FCF8E`   | `#1B9E6A`   | nominal/healthy                     |

### Severity (identical hue meaning in both themes)

| Token          | Dark      | Light     | Meaning         |
| -------------- | --------- | --------- | --------------- |
| `--sev-low`    | `#E8C547` | `#A8860B` | ratio < 1.5     |
| `--sev-medium` | `#F08C3A` | `#C05E12` | 1.5 ≤ ratio < 2 |
| `--sev-high`   | `#F4564E` | `#C42D25` | ratio ≥ 2       |

Rules: warm hues are reserved exclusively for severity. `--ok`/`--accent` never
encode alarm. Severity is never conveyed by color alone (shape/label always
accompany: ▲ HIGH, ◆ MEDIUM, ● LOW).

## 3. Typography

- **UI / headings**: `"Space Grotesk"` — geometric, slightly technical, distinct
  from the Inter-everywhere look. Weights 400/500/700.
- **Data / numerals / code**: `"IBM Plex Mono"` — all measurements, timestamps,
  ratios, IDs render in mono with `font-variant-numeric: tabular-nums` so
  columns of readings align like an instrument.
- Self-hosted via `@fontsource` (no CDN flash, offline-safe).

Scale (rem): 0.6875 (micro labels, uppercase, +0.08em tracking) · 0.8125 (body
small) · 0.9375 (body) · 1.125 (panel title) · 1.5 (page title) · 2.25/3 (hero
verdict numerals, mono).

## 4. Spacing & layout

- 4px base unit; spacing steps 4/8/12/16/24/32/48/64.
- App frame: fixed left rail (220px, collapsible to 64px icon rail) + top
  status bar (time-range control, session, theme) + content max-width 1440px.
- Grid: 12-col, 24px gutters; panels snap to grid. Density: compact tables
  (40px rows), generous around hero numbers.
- Breakpoints: ≥1280 full grid · 768–1279 stacked two-col · <768 single column,
  rail becomes bottom sheet nav.

## 5. Motion

Purposeful only; every animation maps to a datum:

| Element                           | Motion                                                                                   | Information carried                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Wind streams (hero/auth, canvas)  | particle flow field, speed ∝ recent anomaly rate (calm when 0)                           | "how agitated is the system"                              |
| 3D turbine rotor (hero, /twin)    | nominal → steady spin · elevated → derated · critical → near-stop + beacon               | machine verdict (turbine practice)                        |
| Status ring                       | arc sweep on load to severity proportions                                                | severity mix                                              |
| Threshold chart                   | crosshair + nearest-point snap, no entry animation                                       | inspection                                                |
| Live "last updated" dot           | 2s pulse only when a query is refetching                                                 | data freshness                                            |
| Page/card enter (motion springs)  | one rise+fade per route change, stiff spring, no bounce                                  | spatial continuity between screens                        |
| Control-center launch (post-auth) | ~1.4 s overlay: rotor spins up, wind builds, view pushes forward to reveal the dashboard | "the system is coming online" — masks route/fetch latency |
| Panel/skeleton                    | 150ms fade, no slides/bounces                                                            | loading                                                   |

Rules: durations 120–250ms (UI), springs stiff (stiffness ~420, damping ~36),
easing `cubic-bezier(0.2,0,0,1)`; **all non-essential motion disabled under
`prefers-reduced-motion`** (wind field and rotor render static frames, ring
renders statically, springs collapse via `MotionConfig reducedMotion="user"`);
never loop attention-seeking animation.

## 6. Iconography

- Lucide icons, 1.5px stroke, 16/20px — consistent with hairline aesthetic.
- Domain glyphs (status ring, severity shapes, schematic turbine) are bespoke
  inline SVG, stroke-based, using `currentColor` so they theme automatically.
- No emoji in UI; no filled blob illustrations.

## 7. Charts

- Line/area: reconstruction error (mono cyan line) vs threshold (dashed
  `--text-faint` line); area between error and threshold fills `--sev-high` at
  20% only where error exceeds threshold (the "breach band" — instantly legible).
- Event marks: severity shapes on the time axis.
- Heat-strip: feature vector rendered as one row of value-mapped cells
  (`--accent` ramp), tooltip gives index+value.
- Axes: mono micro labels, UTC times with local offset hint; gridlines
  `--border` at 50%.

## 8. Accessibility

- All text pairs ≥ 4.5:1 contrast in both themes (severity-on-bg pairs checked;
  severity text always rendered on `--bg-raised`, not on severity fills).
- Severity = color + shape + text everywhere.
- Full keyboard support: rail and tables tab-navigable, charts expose data via
  accessible table fallback (`<summary>`-style "view as table" per chart).
- Focus ring: 2px `--accent` outline, offset 2px, never removed.
- `aria-live="polite"` on refetch status & session-expiry warning.
- Forms: visible labels, inline RFC-7807 `errors[]` mapped to fields.
- Light theme is full-fidelity (not an afterthought); honors
  `prefers-color-scheme`, user override persisted.

## 9. Voice & copy

- Verdict language is mechanical and calm: "Nominal — 0 anomalies in window",
  "Attention — 1 HIGH event", never "Great job!" or alarmist exclamation.
- Empty states explain the _cause_ and the _next action_ ("No inferences in the
  last 24 h. The pipeline may be idle — widen the range.").
- Timestamps: `2026-05-21 11:29:59 UTC` mono; relative form ("21 d ago") as
  secondary text only.
