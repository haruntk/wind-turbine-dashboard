# Quality Review — WindGuard frontend

Reviewed 2026-06-11, after implementation. Gates run on final tree.

## 1. Automated gates

| Gate                                          | Result                                                                                                                                       |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `tsc -b` (strict, `noUncheckedIndexedAccess`) | ✅ 0 errors                                                                                                                                  |
| `eslint .` (typescript-eslint + react-hooks)  | ✅ 0 errors, 0 warnings                                                                                                                      |
| `prettier --check .`                          | ✅ clean                                                                                                                                     |
| `vite build`                                  | ✅ builds in ~6 s                                                                                                                            |
| Bundle budget (initial route, gzip)           | ✅ ~126 kB JS (react 32 + query/zod/zustand 28 + app 66) + 4.4 kB CSS — under the 250 kB budget; charts (d3, 16 kB) and every page lazy-load |

Live integration verified against the production API during development
(register/login flow, dashboard summary, anomaly logs incl. detail/404/400
shapes, role-denial behavior).

## 2. Findings & fixes applied during review

1. **Vite/TS environment types missing** → added `src/vite-env.d.ts` with a
   typed `ImportMetaEnv`, `@types/node` for `vite.config.ts`. (Found by `tsc`.)
2. **Fast-refresh warnings in `router.tsx`** → file-level disable with
   justification (exports a route table, not components).
3. **Backend 403-as-500 quirk** → `ApiError.maybeForbidden` + dedicated
   error-state copy; role gating duplicated in router guards and nav so
   under-privileged users never hit those endpoints.
4. **Query-key churn** → "now" rounded to the minute in `resolveRange` so
   rolling presets produce stable cache keys.
5. **Huge dynamic range in error values** (live data: 4.5×10⁵ vs threshold 3)
   → adaptive log-scale switch in `ThresholdChart`, scientific notation in
   `formatMeasure`, ratio capped in `RatioGauge` (12× display cap with true
   value in text).

## 3. UX review

- **Empty-first**: every panel has a distinct empty state with cause + next
  action (production DB currently has 1 anomaly event and 0 sensors — verified
  this renders informatively, not broken).
- **Session**: 60-min JWT counted down in the top bar; warning state under
  5 min (`aria-live="polite"`); expiry redirects to `/login?from=…` preserving
  the path; 401 from any request purges the session centrally.
- **Time window**: one global control drives all range queries; custom ranges
  validated client-side (start < end, ≤ 90-day retention) before any request.
- **Loading**: skeletons everywhere; charts render without entry animation;
  refetch is shown via a single pulse dot, not spinners per panel.
- **Errors**: RFC-7807 `detail` surfaced verbatim; field errors mapped onto
  form fields; retry buttons on every query error.

## 4. Accessibility review

- Severity always color + shape + text (`▲ HIGH` …); charts have `role="img"`
  labels **and** a "View as table" fallback with real `<table>` markup.
- Keyboard: nav, tables (event rows are tab-focusable, Enter opens), dialogs
  (native `<dialog>` modal focus behavior), schematic zones (`role="button"`,
  Space/Enter).
- Forms: visible labels, `aria-invalid`/`aria-describedby` wiring, `role="alert"`
  errors.
- `prefers-reduced-motion`: all animation (wind drift, pulses, skeleton fade)
  collapses to static via a global media query.
- Both themes checked for ≥4.5:1 on text pairs; severity text never sits on a
  severity-colored fill.

## 5. Performance review

- Route-level code splitting; fonts self-hosted (woff2, weight-subset).
- React Query staleTimes tuned per dataset (30 s telemetry → 30 min sensor
  catalog); dashboard auto-refreshes at 60 s; 4xx never retried.
- Charts are plain SVG with memoized geometry — no canvas/chart runtime.
- `manualChunks` splits react / query vendor groups for long-term caching.

## 6. Remaining risks / known limitations

1. **Role-id mapping assumption** — `PUT /api/users/{id}` takes a numeric
   `roleId`, but the API exposes no roles endpoint. The UI assumes seeder
   insert order (1 admin / 2 operator / 3 viewer). If the database was seeded
   differently, role changes will mis-assign; the API's response is surfaced
   so an admin would notice immediately. _Backend fix suggestion: expose
   `GET /api/roles` or accept role names._
2. **403-as-500** — until the backend handler ordering is fixed
   (`AccessDeniedException` should rethrow before the catch-all), genuine
   server errors and permission denials on operator endpoints are
   indistinguishable; the UI words this honestly.
3. **No refresh token** — sessions hard-stop at 60 min by design; mid-form
   expiry loses unsaved dialog input (small surface: one edit dialog).
4. **1000-row cap** — `latest` endpoints cap at 1000; very dense 90-day ranges
   on `/api/anomalies/results` could return large payloads; the chart handles
   thousands of points, but if the pipeline ever runs at high frequency a
   server-side bucketing endpoint would be the right fix.
5. **Cold starts** — Cloud Run min-instances=0 means the first query after idle
   can take seconds; the network-error copy mentions cold starts and React
   Query retries (2×, backoff) absorb most of it.
6. **No e2e/unit test suite yet** — gates are type/lint/build + live manual
   verification. Playwright smoke tests would be the next investment.

---

## 7. WindGuard evolution review (2026-06-11)

Re-ran all gates after the VIGIA → WindGuard evolution (3D twin, wind field,
motion, imagery, rebrand — see docs/windguard-evolution.md).

| Gate                                              | Result                                                                                                                                                                     |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tsc -b` / `eslint .` / `prettier`                | ✅ clean                                                                                                                                                                   |
| `vite build`                                      | ✅                                                                                                                                                                         |
| Initial JS (react 31.8 + query 27.9 + index 94.2) | ✅ ~154 kB gzip — inside the 180 kB evolution budget (motion accounts for most of the growth)                                                                              |
| `three` chunk (137.3 kB gzip)                     | ✅ **lazy** — reachable only through the dynamic import in `Turbine3D`; fetched when a 3D canvas scrolls within 200 px of the viewport, never on auth or data-table routes |
| Auth backdrop                                     | 137.7 kB webp (desaturated at source via imgix params), behind a theme veil; `decoding="async"`                                                                            |
| OG cover                                          | 107.6 kB jpg, 1200×630                                                                                                                                                     |

Fixes applied during this review:

1. **TS18047 in WindField** — null-narrowing doesn't reach hoisted function
   declarations; restructured to `runWindField(canvas, ctx, …)` with non-null
   parameters.
2. **PolarGridHelper material typing** — stored as `LineBasicMaterial` once at
   construction instead of repeated casts.

Evolution-specific risks / notes:

1. **WebGL availability** — if context creation or the chunk load fails, the
   canvas placeholder degrades to a static "3D model unavailable" mark; data
   panels are unaffected.
2. **Animation honesty** — rotor speed/beacon encode the monitoring verdict,
   not measured RPM; this is captioned in the UI itself on both surfaces.
3. **Role-id mapping and 403-as-500** backend risks from §6 are unchanged.
4. **Lighthouse** — not run in this environment; the budget was enforced via
   bundle accounting instead. Worth a real Lighthouse pass post-deploy
   (expectation: 90+ — initial JS is modest, 3D and imagery are
   lazy/veiled, fonts self-hosted).

---

## 8. Performance pass (2026-06-12)

Investigated a reported ~10–12 s render on Feature Vectors despite a 200–500 ms
API. Profiled the production build with a puppeteer/CDP harness before changing
code (full writeup: [performance-audit.md](performance-audit.md),
[performance-results.md](performance-results.md)).

Root cause: `HeatStrip` emitted `3 × dims` SVG nodes per vector (rect + title +
text), so 50 × 256-dim windows = ~26 k nodes in one unbreakable render task.
Two more pages shared the unbounded-table class; one chart leaked a hidden
fallback table into the DOM.

Fixes (each profiling-justified):

1. **Canvas `HeatStrip`** — a vector is one `<canvas>` (3 nodes), peak-preserving
   when dims exceed pixel width; values on demand via a pointer readout.
   50 × 256 data→painted **6 163 ms → 24 ms**.
2. **Row virtualization** (`shared/ui/useVirtualRows`, react-virtual) on the
   three uncapped time-series tables — Vectors, Inferences, Anomalies. The
   1000-row range that hung the tab now paints in 32 ms.
3. **Gated chart fallback** — `ThresholdChart`'s "view as table" mounts rows only
   when expanded (was 2 000 hidden `<tr>` on Inferences).
4. **Mode-gated queries** — Vectors and Inferences no longer fetch the inactive
   window mode's (unbounded) payload.
5. **Control-center launch** — app-level post-auth overlay that spans the
   `/login → /` navigation, masking route/fetch latency; light SVG rotor + the
   existing canvas wind field, not the 3D chunk. ~1.4 s, reduced-motion safe.

Gates re-run green (`tsc -b`, `eslint .`, `prettier --check .`, `vite build`).
Initial JS 154 → 157.4 kB gzip (launch overlay; react-virtual is a lazy chunk,
not on the entry path) — inside the 180 kB budget. Worst-case main-thread block
on operator routes dropped from multiple seconds to ≤ 134 ms at 4× CPU throttle.
