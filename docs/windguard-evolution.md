# WindGuard Evolution — Audit, Direction, Plan

VIGIA shipped as a working condition-monitoring console. This document is the
audit and design direction for evolving it into **WindGuard** — a premium
renewable-energy platform — without rewriting working code.

## 1. Audit of the current UI

What already works (keep, don't touch):

- Instrument-cluster aesthetic: hairline borders, 2px radii, mono numerals.
- Domain-true visualizations: threshold-breach chart, severity status ring,
  ratio gauge, feature heat strips, schematic sensor placement.
- Honest data behavior: empty-first states, session countdown, role gating,
  RFC-7807 error surfacing.
- Performance discipline: ~126 kB gzip initial, route splitting, tuned caching.

Weak / "AI-generated dashboard" tells found:

| #   | Finding                                                                               | Where           | Fix                                                                                |
| --- | ------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------- |
| A1  | Hero is text + numbers only; first impression is generic                              | Overview        | 3D turbine as the hero's right half, driven by the live verdict                    |
| A2  | Wind ambience is four repeating dashed SVG paths — visibly loops, reads as decoration | hero, auth      | Replace with a particle flow field (canvas, GPU-composited, organic motion)        |
| A3  | Stats row is plain label+number pairs — "KPI card" smell                              | hero            | Telemetry blocks: bordered instrument cells with module codes and tone edges       |
| A4  | Panels are visually interchangeable; no sense of "equipment"                          | all pages       | Module index codes on panel headers (01 · SEVERITY MIX), hover edge response       |
| A5  | Page changes teleport; dialogs pop with no spatial logic                              | router, dialogs | Spring enter transitions (motion), dialog scale/fade via CSS                       |
| A6  | No imagery anywhere — the product never shows the physical asset it guards            | auth            | One cinematic wind-farm photograph behind the auth card, heavily veiled            |
| A7  | Sensor schematic is the only "asset" view; no flagship screen                         | —               | Dedicated Digital Twin route: 3D turbine + zone markers + telemetry + event ticker |
| A8  | Tab title/brand still carry the working name                                          | everywhere      | Full brand migration to WindGuard (see brand-migration.md)                         |

## 2. Design direction — "engineering twilight"

Positioning between aviation software, industrial monitoring and digital-twin
platforms. The existing token system stays; the direction sharpens it:

1. **The machine is present.** The turbine itself — procedural, schematic-real,
   matte — appears where state is communicated (hero, twin). Never a glossy
   game asset: flat materials, hairline polar grid, instrument lighting.
2. **Air is the texture.** Wind streams move through hero/auth surfaces as
   faint particle trails. Subconscious, sub-1% visual weight, frozen under
   reduced motion. Never on dense data screens.
3. **State maps to physics.** Rotor behavior follows real turbine practice:
   nominal → steady rotation; elevated severity → derated (slow); critical →
   near-stop + beacon. Animation is information or it doesn't exist.
4. **Modules, not cards.** Panels are numbered operational modules with
   instrument codes; metrics live in telemetry blocks with tone edges, not KPI
   cards.
5. **Motion is mechanical.** Springs tuned stiff (response, not bounce);
   one enter transition per page; hover states respond like switchgear:
   immediate, small, certain.
6. **Honesty above spectacle.** The API has no power output, no RPM, no wind
   speed, no per-component health. WindGuard visualizes verdicts, severity,
   error/threshold and sensor topology — and labels derived/animated states as
   such. Nothing is faked.

## 3. Technology decisions for the evolution

| Need              | Choice                                                   | Why                                                                                                                                                                                                                                                                                                  |
| ----------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3D turbine        | **Three.js, plain (no React Three Fiber)**               | One procedural model + one animation loop. Imperative Three keeps full control of pausing/visibility/DPR, avoids the R3F reconciler and ~35 kB of wrapper for a scene with no React-managed scene graph. Whole module is a lazy chunk loaded only when the hero/twin canvas approaches the viewport. |
| Wind streams      | **Canvas 2D particle flow field**                        | ~3 kB of our own code; trails via alpha-fade compositing (GPU-composited layer). A WebGL shader would be heavier to load than the effect it draws.                                                                                                                                                   |
| Microinteractions | **motion (Framer Motion) via LazyMotion + `m`**          | Spring physics and interruptible transitions that CSS can't express; `domAnimation` feature set keeps it ~+18 kB gzip instead of ~40. `MotionConfig reducedMotion="user"`.                                                                                                                           |
| Imagery           | **Single cinematic photograph (Unsplash license), webp** | One asset, heavily veiled, lazy where offscreen. No stock clichés, no AI illustrations.                                                                                                                                                                                                              |

## 4. Performance contract (Phase 9)

- Initial JS budget: **< 180 kB gzip** (was ~126; motion adds ~18).
- `three` ships as its own lazy chunk (~170 kB gzip) fetched **only** when a
  3D canvas scrolls near the viewport; placeholder renders instantly.
- All ambient rendering pauses when off-screen (`IntersectionObserver`) and
  when the tab is hidden; DPR capped at 2; reduced motion → static frames.
- Images: webp, explicit dimensions, `loading="lazy"` off-screen, veiled so
  quality artifacts are invisible.

## 5. Implementation order

1. Brand migration (rename, favicon, OG, storage-key migration, page titles)
2. WindField particle layer (replaces WindDrift)
3. Turbine 3D module (lazy) + Overview hero integration
4. Digital Twin route
5. Telemetry blocks, arc gauge, module codes, ring ticks
6. Motion provider + page/dialog transitions
7. Auth imagery
8. Gates, budgets, docs

Explicit non-goals: redesigning data pages that already work (tables, charts,
filters), fabricating wind/power/RPM metrics, theming churn.
