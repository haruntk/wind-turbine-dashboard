# Performance Results — before / after

Companion to [performance-audit.md](performance-audit.md). All browser numbers
are from the **production build** (`vite build` + `vite preview`) driven by
headless Chrome over CDP, against the contract-faithful mock backend
(`scripts/perf/mock-api.mjs`) so payload shape is controlled and reproducible.
"data → painted" = time from the response body resolving to the frame after the
table has rows; "longest task" = the largest single main-thread block in that
window (what the user experiences as a freeze).

Reproduce:

```bash
node scripts/perf/mock-api.mjs &                       # :8099
VITE_API_BASE_URL=http://localhost:8099 npm run build
npx vite preview --port 4173 --strictPort &            # :4173
node scripts/perf/measure-vectors.mjs                  # add --throttle 4 for mid-range CPU
```

## 1. Feature Vectors — the reported page

Desktop, unthrottled (1×). The page default is "Latest 50"; the `features`
array width (FFT dims) is unbounded in the contract.

| shape (rows × dims) | data → painted (before → after) | longest task (before → after) | table DOM nodes (before → after) |
| ------------------- | ------------------------------- | ----------------------------- | -------------------------------- |
| 50 × 64             | 289 ms → **21 ms**              | 262 ms → **0**                | 6.7 k → **~0.15 k**              |
| 50 × 256            | 6 163 ms → **24 ms**            | 6 081 ms → **0**              | 25.9 k → **~0.15 k**             |
| 50 × 1024           | 98 258 ms → **28 ms**           | 97 948 ms → **0**             | 102.7 k → **~0.15 k**            |
| 1000 × 256 (range)  | hung > 180 s → **32 ms**        | tab unresponsive → **0**      | would be ~770 k → **~0.15 k**    |

The reported "10–12 s" sits on the old curve at ~256 dims (or fewer dims on a
slower CPU). After: every shape paints in **20–32 ms** with **no** long task,
because a vector is now one `<canvas>` (3 nodes) instead of `3 × dims` SVG
elements, and only the ~20 visible rows are in the DOM.

### Mid-range machine (4× CPU throttle), after

| shape              | first paint (full page) | longest task |
| ------------------ | ----------------------- | ------------ |
| 50 × 256           | 768 ms                  | 71 ms        |
| 50 × 1024          | 897 ms                  | 72 ms        |
| 1000 × 256 (range) | 1 063 ms                | 98 ms        |

Targets met on a throttled machine: first content < 1 s, fully interactive < 2 s
(the prior build at the same throttle would extrapolate to ~24 s for 50 × 256).

## 2. Global review — the same class elsewhere

The audit found two more pages with the unbounded-table pattern and one source
of dead DOM. All measured, all fixed via one shared helper
(`shared/ui/useVirtualRows`).

### Model Inferences (operator) — 4× throttle

| metric                         | before   | after        |
| ------------------------------ | -------- | ------------ |
| 2 000 results, longest task    | 1 559 ms | **134 ms**   |
| 2 000 results, time to painted | 3 306 ms | **1 367 ms** |
| total DOM nodes (1×, 2 000)    | 28 641   | **814**      |
| hidden chart-fallback `<tr>`   | 2 000    | **0**        |

(The collapsed "View as table" fallback was rendering all rows into the DOM;
it now mounts rows only when expanded — fixes Overview, Inferences and the
anomaly detail view, which all use `ThresholdChart`.)

### Anomaly events — 4× throttle

| metric                      | before | after      |
| --------------------------- | ------ | ---------- |
| 1 000 logs, longest task    | 592 ms | **127 ms** |
| 1 000 logs, total DOM nodes | 10 165 | **397**    |

### Duplicate requests removed

Feature Vectors and Model Inferences each issued **both** window-mode queries on
every visit (the unbounded range payload downloaded behind the "Latest" tab).
Each now gates the inactive mode with React Query `enabled`; the data path is
untouched otherwise. Twin / Sensors / Anomaly-detail were already correctly
gated and shared cache keys — left alone.

### Non-findings (measured or inspected, deliberately not changed)

- **Data path** (`JSON.parse` → zod → `formatMeasure`): ≤ 350 ms even on a
  pathological 24 MB payload; innocent. No worker, no zod replacement.
- **Session countdown**: the per-second tick is isolated to `SessionChip`
  (~3 nodes), not the shell — correct already.
- **WindField / 3D turbine**: pause off-screen and under reduced motion; 3D is a
  lazy, viewport-gated chunk. No change.
- Premature work avoided: no `requestIdleCallback` chunking (post-fix commits
  are O(visible rows) ≈ ms), no blanket `useCallback`, no server-pagination
  shim (the API has none — noted as a backend suggestion; virtualization covers
  the client).

## 3. Login → control center transition

A post-authentication overlay (`shared/motion/ControlRoomLaunch`) rendered at
the app root, above the router, so it spans the `/login → /` navigation. The
dashboard mounts and fetches **underneath** it; the overlay then dissolves
forward to reveal an already-warm control center.

- **Sequence**: rotor spins up (ease-in) · wind field builds (agitation
  0.3 → 0.95) · view pushes forward · dashboard revealed. ~1.4 s total (inside
  the 1.0–1.8 s brief).
- **It hides latency, doesn't add it.** During the sequence the only main-thread
  blocks measured were the dashboard's own mount (86 ms + 55 ms) — and they
  happen _under_ the opaque overlay, invisible to the user.
- **FPS**: avg frame 8 ms over the sequence (~125 fps headroom); 5 frames > 20 ms.
- **Cost**: light inline-SVG rotor + the existing canvas wind field — **not** the
  137 kB 3D chunk, which would have worsened the very latency this masks.
- **Reduced motion**: the sequence is skipped entirely (verified: navigates
  straight to `/`, no overlay).

## 4. Bundle (production build, gzip)

| chunk                            | gzip         | when it loads                                 |
| -------------------------------- | ------------ | --------------------------------------------- |
| `index` (app + launch overlay)   | 97.8 kB      | entry                                         |
| `react`                          | 31.8 kB      | entry                                         |
| `query`                          | 27.9 kB      | entry                                         |
| **initial JS total**             | **157.4 kB** | — (CSS +5.3 kB)                               |
| `ThresholdChart` (d3)            | 16.1 kB      | lazy — Overview / Inferences / Anomaly detail |
| `useVirtualRows` (react-virtual) | 7.5 kB       | lazy — Vectors / Inferences / Anomalies       |
| `three`                          | 137.3 kB     | lazy — Overview / Twin only, viewport-gated   |
| per-route page chunks            | 1–5 kB ea    | lazy per route                                |

Initial JS moved from ~154 kB → **157.4 kB** gzip: the only entry-bundle growth
is the launch overlay + `AnimatePresence` (+3.3 kB). React Virtual was added but
is **not** on the entry path — it splits into the lazy `useVirtualRows` chunk
fetched only by the three data tables that use it. Still well under the 180 kB
evolution budget.

## 5. Gates

`tsc -b` (strict, `noUncheckedIndexedAccess`), `eslint .`, `prettier --check .`,
and `vite build` all pass on the final tree. Browser behavior verified by the
puppeteer harness above (render timings, virtualization windowing at top/middle/
bottom of a 1 000-row range, canvas heat strip + hover readout, launch sequence
frames, reduced-motion skip).

**Lighthouse** was not run in this environment (no headless Lighthouse runner
wired in CI); the budget was enforced by bundle accounting and the long-task
profiling above. A real Lighthouse pass is worth running post-deploy — the
expectation is a clear improvement in Total Blocking Time on the operator pages,
since the worst-case main-thread block on those routes dropped from multiple
seconds to ≤ 134 ms.
