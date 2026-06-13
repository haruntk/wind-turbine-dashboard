# WindGuard — Wind Turbine Condition Monitor

A condition-intelligence console for a single instrumented wind turbine running
an LSTM-autoencoder anomaly-detection pipeline. Frontend for the
[wind-turbine-api Spring Boot backend](https://wind-turbine-api-523929779985.europe-west3.run.app)
(Cloud Run, TimescaleDB).

![stack](https://img.shields.io/badge/React%2019-TypeScript%20strict-blue)

## What it does

- **Overview** — machine-state verdict with a live 3D turbine (rotor mirrors
  the monitoring verdict), severity ring, telemetry blocks and the
  reconstruction-error-vs-threshold trace for a global time window (24 h → 90 d).
- **Digital Twin** — the signature screen: 3D asset view with sensor-zone
  markers, operational state gauges and an anomaly event ticker.
- **Anomaly events** — severity-filtered event log with breach-ratio detail view
  and ±6 h inference context.
- **Model inferences** (operator+) — every LSTM evaluation, charted against its
  threshold with breach bands.
- **Feature vectors** (operator+) — what the model saw, rendered as heat strips.
- **Sensor anatomy** — schematic turbine with the live channel catalog.
- **Access control** (admin) — user/role management plus an API health strip.

Roles are mirrored from the backend ACLs (viewer / operator / admin); the JWT
session (60 min, no refresh endpoint) is counted down visibly and re-login
preserves your location.

## Develop

```bash
npm install
npm run dev          # http://localhost:3000 (port matters: backend CORS allow-list)
```

### Environment profiles

Like the backend's Spring profiles, the frontend has committed, secret-free
profile files selected by Vite mode:

| Profile       | Command              | API target                                  |
| ------------- | -------------------- | ------------------------------------------- |
| `development` | `npm run dev`        | local backend at `http://localhost:8080`    |
| `remote`      | `npm run dev:remote` | deployed Cloud Run API (local frontend)     |
| `production`  | `npm run build`      | deployed Cloud Run API (what gets deployed) |

Personal overrides: copy `.env.example` to `.env.local` (gitignored, beats all
profiles) or `.env.development.local` (dev only). Non-production profiles show
an environment badge in the UI so you always know which backend you're on.

### Local end-to-end testing

1. Start the backend (in `wind-turbine-api-spring/wind-turbine-api`):
   ```bash
   docker compose up -d            # TimescaleDB (from the backend repo root)
   ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
   ```
2. Start the frontend: `npm run dev` → http://localhost:3000. The dev server
   must stay on port 3000 — the backend's default `CORS_ALLOWED_ORIGINS` only
   allows that origin.
3. Register an account in the UI (new accounts are `viewer`). To unlock
   operator/admin screens, promote yourself directly in the local DB:
   ```sql
   UPDATE users SET role_id = (SELECT role_id FROM roles WHERE role_name = 'admin')
   WHERE email = 'you@example.com';
   ```
   then sign out/in to get a fresh token with the new role.
4. Notes for local runs: the admin page's API-health chip shows `N/A` locally
   because actuator lives on the management port (8081); on Cloud Run it
   reports UP/DOWN normally.

## Quality gates

```bash
npm run typecheck    # tsc strict, noUncheckedIndexedAccess
npm run lint         # eslint 9 flat config
npm run format:check # prettier
npm run build        # tsc -b && vite build
```

## Documentation

| Doc                                                                | Contents                                                        |
| ------------------------------------------------------------------ | --------------------------------------------------------------- |
| [docs/backend-analysis.md](docs/backend-analysis.md)               | Reverse-engineered API contract, verified live behavior, quirks |
| [docs/product-strategy.md](docs/product-strategy.md)               | Personas, workflows, prioritization                             |
| [docs/design-system.md](docs/design-system.md)                     | Tokens, typography, motion, accessibility rules                 |
| [docs/frontend-architecture.md](docs/frontend-architecture.md)     | Stack rationale, folder structure, data flow, caching           |
| [docs/windguard-evolution.md](docs/windguard-evolution.md)         | UI audit, WindGuard design direction, evolution plan            |
| [docs/brand-migration.md](docs/brand-migration.md)                 | VIGIA → WindGuard rename audit and follow-ups                   |
| [docs/performance-audit.md](docs/performance-audit.md)             | Feature Vectors profiling, findings, optimization decisions     |
| [docs/performance-results.md](docs/performance-results.md)         | Before/after timings, bundle sizes, launch transition           |
| [docs/review.md](docs/review.md)                                   | Quality review findings and remaining risks                     |
| [docs/google-cloud-deployment.md](docs/google-cloud-deployment.md) | Cloud Run / Firebase / GCS+CDN deployment guides                |
