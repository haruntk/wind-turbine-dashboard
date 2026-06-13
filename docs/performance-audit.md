# Performance Audit — Feature Vectors page (and app-wide)

Audited 2026-06-12. Symptom reported from production use: API responds in
200–500 ms but the Feature Vectors page takes ~10–12 s to render.

## 1. Methodology — measure first

The live DB's vector dimension/row volume can't be reproduced on demand (the
`features` endpoint is operator-gated and the pipeline owns the data), so the
audit uses a controlled harness with the **real production build**:

- `scripts/perf/parse-bench.mjs` — Node micro-benchmark of the pure data path
  (`JSON.parse` → zod boundary validation → `formatMeasure` per cell) across a
  grid of payload shapes.
- `scripts/perf/mock-api.mjs` — a contract-faithful stand-in backend with
  adjustable dataset shape (`POST /__config {dims, rangeRows}`).
- `scripts/perf/measure-vectors.mjs` — puppeteer (headless Chrome, CDP) driving
  the **production build** (`vite build` + `vite preview`), instrumented before
  any app code runs: per-fetch network/body timing, `longtask` and Event-Timing
  observers, and a MutationObserver+rAF "table painted" mark.

Shapes were chosen from the backend contract: `latest` caps at 50 (page
default) but `features` is an **unbounded** `double[]` (FFT windows), and the
range endpoint has **no row cap at all** (no pagination in the API).

## 2. Measurements (before)

### 2.1 Data path (Node, best of 5)

| rows | dims | payload | JSON.parse | zod parse | formatMeasure × cells |
| ---- | ---- | ------- | ---------- | --------- | --------------------- |
| 50   | 64   | 0.1 MB  | 0.3 ms     | 0.4 ms    | 0.4 ms                |
| 50   | 256  | 0.2 MB  | 1.3 ms     | 0.8 ms    | 1.4 ms                |
| 50   | 1024 | 1.0 MB  | 5.2 ms     | 2.7 ms    | 16.5 ms               |
| 1000 | 256  | 4.8 MB  | 26.8 ms    | 14.9 ms   | 28.9 ms               |
| 1000 | 1024 | 19.1 MB | 107.4 ms   | 79.5 ms   | 118.0 ms              |
| 5000 | 256  | 24.1 MB | 137.0 ms   | 81.8 ms   | 146.1 ms              |

**Verdict: the data path is innocent.** Even a pathological 24 MB payload costs
~350 ms total. Network + parsing cannot explain 10–12 s.

### 2.2 Browser (production build, headless Chrome, unthrottled desktop)

| scenario        | DOM nodes | fetch (net/body) | data → painted | longest main-thread task |
| --------------- | --------- | ---------------- | -------------- | ------------------------ |
| 50 × 64 dims    | 6.9 k     | 7.6 / 6.0 ms     | **289 ms**     | 262 ms                   |
| 50 × 256 dims   | 26.1 k    | 7.5 / 1.1 ms     | **6 163 ms**   | 6 081 ms                 |
| 50 × 1024 dims  | 102.9 k   | 15.9 / 7.3 ms    | **98 258 ms**  | 97 948 ms                |
| 1000 × 256 dims | —         | —                | **> 180 s**    | blocked CDP itself       |

The 1000-row range scenario blocked the main thread so completely that the
DevTools protocol timed out — the tab is effectively hung. Render cost grows
**superlinearly** with cell count (4× the cells ⇒ ~16–23× the time), and it is
one single long task: no paint, no input, no interruption.

The user-reported 10–12 s sits exactly on this curve (≈ 300–400 dims at
50 rows, or 256 dims on a mid-range machine).

### 2.3 The ten questions, answered

| #   | Question            | Measured answer                                                             |
| --- | ------------------- | --------------------------------------------------------------------------- |
| 1   | Network duration    | 7–16 ms (localhost); 200–500 ms in prod per user report — fine either way   |
| 2   | JSON parsing        | 1–7 ms at page shapes (≤ 137 ms at 24 MB)                                   |
| 3   | State update        | not measurable as a cost — one React-Query cache write per response         |
| 4   | React rendering     | dominant, fused with §6/§7 in one long task (see breakdown below)           |
| 5   | Component mount     | route chunk 1.7 kB gzip; mount without data ~30 ms                          |
| 6   | Table rendering     | the bottleneck: rows × dims × ~3 DOM nodes                                  |
| 7   | Chart rendering     | the same nodes — each `HeatStrip` is `dims` SVG `<rect>` + `<title>` + text |
| 8   | Filtering           | server-side (`scenario` param) — no client cost; input handling is §10      |
| 9   | Sorting             | none exists on this page (server returns time-ordered data) — n/a           |
| 10  | Unnecessary renders | yes — two (F2, F4 below)                                                    |

## 3. Findings

### F1 — `HeatStrip` materializes every feature as 3 DOM nodes _(the bottleneck)_

`src/shared/charts/HeatStrip.tsx` rendered one `<rect>` **plus** a `<title>`
element **plus** its text node per dimension; with 50 rows × 1024 dims that is
~150 k React elements and ~103 k DOM nodes for a strip the user perceives as
one image. React reconciliation + SVG layout (`preserveAspectRatio="none"`,
percentage width) executes as one unbreakable 6–98 s task. The `<title>`
tooltips also forced a `formatMeasure` call per cell up front, for values
nobody has hovered yet.

### F2 — both window modes fetch on every mount

`VectorsPage` called `useLatestVectors(50)` **and** `useVectorsByRange(...)`
unconditionally. The hidden mode's query runs anyway: every page visit also
downloaded and zod-parsed the full **unbounded range payload** (multi-MB at
realistic shapes) that nothing displayed. Verified in the harness: switching
to range mode triggered **no fetch** — the data had already been fetched
during initial load (`rangeSwitch.fetch = null`).

### F3 — the range table has no row bound and no virtualization

`GET /api/features?start&end` has no server cap. Combined with F1, 1000 rows
× 256 dims hangs the tab beyond the 180 s protocol timeout. Even with cheap
rows, thousands of `<tr>` in the document are wasted work — only ~20 are
visible.

### F4 — filter keystrokes re-render the whole table

`scenarioInput` state lives in `VectorsPage`, so each keystroke re-renders and
re-diffs the entire table subtree (26 k+ elements at 256 dims). Unthrottled
desktop absorbs it below the 50 ms long-task radar; throttled/large shapes make
typing janky. Structural, trivial to fix, so fixed.

### F5 — non-findings (measured, left alone)

- zod v3 array validation: ≤ 82 ms at 1 M numbers — not worth replacing with
  hand-rolled checks at the cost of contract safety.
- `formatInstant`/`useMemo` usage on the page: fine.
- Route chunk size (1.7 kB gzip): fine.
- No `useEffect` chains, no derived-state anti-patterns, no object cloning on
  this page.

## 4. Decisions (only what the profile justifies)

| Fix                             | Justified by | Approach                                                                                                                                                              |
| ------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Canvas `HeatStrip`              | F1           | One `<canvas>` per row (3 DOM nodes instead of `3×dims`); draw is `dims` `fillRect`s ≈ µs; tooltip on demand via pointermove; same min–max normalization, same visual |
| Row virtualization              | F3           | `@tanstack/react-virtual` (≈3 kB) `useWindowVirtualizer` + spacer rows — document scroll and table semantics preserved                                                |
| `enabled` flag per mode         | F2           | Only the active mode's query runs; both stay cached after first use                                                                                                   |
| Isolate table from filter state | F4           | `memo`-ized `VectorsTable` — keystrokes re-render the toolbar only                                                                                                    |

**Deliberately not done** (cargo-cult guard): `requestIdleCallback`/chunked
rendering (after the fixes the commit is O(visible rows) ≈ ms — nothing left to
chunk); `useCallback` sprinkling; server-side pagination (the API has none —
documented as a backend suggestion; virtualization covers the UI side);
replacing zod; web workers.

Global findings beyond this page are tracked in §2 of
[performance-results.md](performance-results.md) after the same
measure-first treatment.
