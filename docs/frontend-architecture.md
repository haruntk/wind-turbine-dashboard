# Frontend Architecture — WindGuard

## 1. Stack decision

| Dependency                                               | Why it exists (and why not the alternative)                                                                                                                                                                                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **React 19 + TypeScript (strict)**                       | Team-standard component model; strict TS is a project requirement.                                                                                                                                                                                                       |
| **Vite 7**                                               | Instant dev server, first-class TS, trivial static build for Cloud Run/Firebase/GCS.                                                                                                                                                                                     |
| **react-router v7 (library mode)**                       | Route-level code splitting + role-guarded routes. No need for a framework (no SSR — the app sits behind auth, SEO is irrelevant).                                                                                                                                        |
| **@tanstack/react-query v5**                             | The entire API is read-only time-series queries: caching, retries with backoff, refetch-on-window-focus, and request deduplication are exactly its job. Eliminates hand-rolled loading/error state.                                                                      |
| **zustand v5**                                           | Two tiny client-state stores (session, UI prefs). Context would re-render the tree on every tick of the session countdown; Redux is oversized for two stores.                                                                                                            |
| **zod v4**                                               | Runtime validation of API responses at the boundary (backend has no OpenAPI contract — types are hand-derived, so we verify at runtime in dev and fail soft in prod). Also validates the login/register forms with the _same_ rules the backend enforces (regex parity). |
| **d3-scale + d3-shape (only these two modules)**         | The signature charts (threshold-breach band, severity timeline, heat-strips, status ring) are bespoke SVG. A chart library (Recharts/visx) would fight the design and add ~100kB; two d3 math modules add ~10kB and no DOM opinions.                                     |
| **lucide-react**                                         | Stroke icons matching the 1.5px hairline aesthetic; tree-shakeable.                                                                                                                                                                                                      |
| **@fontsource/space-grotesk, @fontsource/ibm-plex-mono** | Self-hosted fonts; no CDN dependency, no FOUT flash.                                                                                                                                                                                                                     |
| **ESLint 9 (flat) + typescript-eslint + Prettier**       | Required lint/format gates.                                                                                                                                                                                                                                              |

**Added in the WindGuard evolution** (see docs/windguard-evolution.md):

| Dependency                             | Why it exists                                                                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **three** (lazy chunk)                 | Procedural digital-twin turbine (hero + /twin). Plain Three.js, no R3F — one model, one loop; imperative control of pausing/visibility/DPR. The ~137 kB gzip chunk loads only when a 3D canvas nears the viewport. |
| **motion** (LazyMotion + domAnimation) | Spring page-enter transitions, card entrances, and the post-auth control-center launch overlay; `reducedMotion="user"`. The `m`/LazyMotion path keeps it roughly half the full library.                            |

**Added in the performance pass** (see docs/performance-audit.md, performance-results.md):

| Dependency                               | Why it exists                                                                                                                                                                                                        |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **@tanstack/react-virtual** (lazy chunk) | Row virtualization for the three uncapped time-series tables (Feature Vectors, Inferences, Anomalies) via one shared `shared/ui/useVirtualRows` hook. Splits into a lazy ~7.5 kB gzip chunk — not on the entry path. |
| **puppeteer-core** (dev only)            | Drives headless Chrome over CDP to profile the production build (render timings, long tasks, DOM counts). Uses the system Chrome — no bundled browser. Never shipped.                                                |

**Deliberate exclusions**

- _React Three Fiber_: unnecessary reconciler for a single imperative scene —
  plain three is smaller and gives direct loop control (windguard-evolution.md §3).
- _Mapbox/Leaflet_: the API has no geo data; a map would be fabricated.
- _axios_: native `fetch` + a 60-line typed client is enough.
- _date-fns/moment_: `Intl.DateTimeFormat` + ms arithmetic covers every need.

## 2. Folder structure (feature-based)

```
src/
  app/                    # composition root
    App.tsx               # providers (Query, Router, Theme)
    router.tsx            # routes + role guards + lazy chunks
    layout/               # AppShell: nav rail, top bar, session indicator
  shared/
    api/
      client.ts           # fetch wrapper: base URL, bearer, problem+json, correlation id
      problem.ts          # RFC-7807 ApiError type + parsing
      queryKeys.ts        # central query-key factory
    config.ts             # env (VITE_API_BASE_URL), constants (90d retention cap)
    lib/                  # time/format utils (UTC formatting, ranges, ratio)
    ui/                   # design-system primitives: Panel, Button, Field,
                          # Skeleton, EmptyState, ErrorState, SeverityBadge,
                          # ThemeToggle, useVirtualRows (table windowing), launch
    charts/               # bespoke SVG/canvas: ThresholdChart, StatusRing,
                          # HeatStrip (canvas), ArcGauge, WindField (particle layer)
    three/                # lazy 3D: turbineScene (three.js chunk) + Turbine3D wrapper
    motion/               # LazyMotion provider, PageEnter/Rise springs,
                          # ControlRoomLaunch (post-auth transition overlay)
  features/
    auth/                 # api, schemas (zod), LoginPage, RegisterPage, session store
    overview/             # verdict hero (3D turbine), severity ring, error timeline
    anomalies/            # event log + event detail (ratio gauge, context)
    inferences/           # OPERATOR: results explorer (error vs threshold)
    vectors/              # OPERATOR: feature-vector heat-strip explorer
    sensors/              # turbine anatomy (schematic SVG) + channel table
    twin/                 # Digital Twin: 3D asset view, zone markers, ticker
    users/                # ADMIN: user management
  styles/                 # tokens.css (themes), base.css
```

Rules: features never import from each other (only from `shared/`); `shared/`
never imports from `features/`; each feature exposes `api.ts` (typed calls +
zod schemas), `queries.ts` (React-Query hooks), and pages/components.

## 3. Data flow

```
component → useXQuery() → queryFn → apiClient.get(path, schema)
   ▲             │              │        ├─ attaches Bearer from session store
   │             │              │        ├─ parses application/problem+json → ApiError
   │             │              │        └─ zod-parses payload (dev: throw, prod: warn+pass)
   └── render { data | isPending → Skeleton | error → ErrorState(retry) }
```

- **Server state** lives exclusively in React Query. No API data in Zustand.
- **Session store** (zustand, persisted to `localStorage`): `{ token, username,
email, role, expiresAt }`. A single interval drives the expiry countdown;
  on 401 from any query → store cleared → redirect to `/login?from=...`.
- **UI store** (zustand, persisted): theme override, global time range
  (preset id or custom start/end), nav rail collapsed.
- **Global time range** is client state, _referenced_ by query keys, so changing
  the range naturally refetches every visible panel.

## 4. API strategy

- **Environment profiles** (mirrors the backend's Spring profiles) via Vite
  modes — committed, secret-free profile files select the API target and a
  visible environment label:

  | Profile       | File               | Command              | API target                                  |
  | ------------- | ------------------ | -------------------- | ------------------------------------------- |
  | `development` | `.env.development` | `npm run dev`        | `http://localhost:8080` (local Spring Boot) |
  | `remote`      | `.env.remote`      | `npm run dev:remote` | deployed Cloud Run API                      |
  | `production`  | `.env.production`  | `npm run build`      | deployed Cloud Run API                      |

  Personal overrides: `.env.local` (all modes) or `.env.<mode>.local`
  (one mode), both gitignored. `config.ts` fails fast with a clear message if
  `VITE_API_BASE_URL` is missing, and exposes `ENV_LABEL` — non-production
  profiles render an environment badge in the top bar and on the login card so
  it is always obvious which backend you are talking to.

- One `request()` wrapper: JSON headers, bearer injection, `X-Correlation-Id`
  (crypto.randomUUID per request), 30s timeout via AbortController, RFC-7807
  parsing into a typed `ApiError { status, title, detail, errors? }`.
- 401 handling centralized in the wrapper (session purge + event); 500 on
  role-gated endpoints is treated as "possibly forbidden" with honest copy
  (documented backend quirk).
- Role gating mirrored in the router (route guards) _and_ the nav (hidden
  entries), since the backend's 403 is unreliable.
- Time params always serialized as ISO instants (`.toISOString()`); range
  validated client-side (start < end, ≤ 90 days lookback) before any request.

## 5. Caching strategy

| Data                            | staleTime | Refetch                                      |
| ------------------------------- | --------- | -------------------------------------------- |
| dashboard summary / model stats | 30 s      | every 60 s while visible (live console feel) |
| anomaly logs / results          | 30 s      | on window focus                              |
| feature vectors                 | 60 s      | manual                                       |
| sensors (static catalog)        | 30 min    | none                                         |
| users                           | 60 s      | on mutation invalidate                       |

- Query keys from one factory: `qk.dashboard.summary(range)`,
  `qk.anomalies.logs(filter)`, ... — range/filter objects serialized stably.
- Retries: 2 with exponential backoff, but **never retry 4xx** (ApiError aware).
- Mutations (user update/delete) invalidate `qk.users.all`.

## 6. Quality gates

- `tsc --noEmit` (strict, no unchecked indexed access), `eslint .`, `prettier --check`.
- Production build budget: initial JS < 250kB gzip (route-level code splitting;
  d3 modules are tiny; fonts subset to latin).
- Accessibility: every chart has a table fallback; keyboard path through all CRUD.

```

```
