# Backend Analysis — Wind Turbine API (Spring Boot)

Source analyzed: `wind-turbine-api-spring` (full source) + live probes against the
deployed service at `https://wind-turbine-api-523929779985.europe-west3.run.app`
(probed 2026-06-11).

---

## 1. System overview

The backend is the serving layer of a **wind turbine condition-monitoring /
predictive-maintenance pipeline**. The implied end-to-end system:

1. Physical sensors on one turbine (accelerometers, temperature, tachometer,
   anemometer, wind vane) stream raw signals.
2. An upstream processing stage windows the signals (FFT window groups:
   `BEARING`, `NACELLE`, `TOWER`, `SLOW`) and produces **feature vectors**
   (`double[]` per timestamp, optional `scenario_label`).
3. An **LSTM autoencoder** scores each feature vector. Each inference produces an
   `anomaly_result`: reconstruction error vs. threshold, `is_anomaly`,
   `model_version`.
4. A DB trigger (`trg_log_anomaly`) converts every anomalous result into an
   **anomaly_log** row with a derived severity:
   - `error/threshold >= 2.0` → `HIGH`
   - `error/threshold >= 1.5` → `MEDIUM`
   - otherwise → `LOW`
5. This API exposes the stored data read-only (plus auth + user admin).

**Crucial framing for the frontend:** the API is a _read/analysis_ surface, not a
control surface. There are no write endpoints for telemetry; the product is an
anomaly-intelligence console, not a SCADA control panel.

## 2. Architecture overview

- Spring Boot 3 (Jakarta), hexagonal architecture: `domain` (models, ports) →
  `application` (services, DTOs, MapStruct mappers) → `infrastructure`
  (JPA adapters, JWT, filters) → `presentation` (controllers, RFC-7807 advice).
- **PostgreSQL + TimescaleDB**. `feature_vectors` and `anomaly_results` are
  hypertables with compression after 7 days and **90-day retention** (older
  chunks are dropped — the frontend should never offer ranges beyond ~90 days).
- Flyway migrations; dashboard aggregates come from SQL functions
  `sp_anomaly_summary` and `sp_model_stats`.
- Stateless JWT security; BCrypt(12) password hashing.
- Observability: correlation-ID filter (`X-Correlation-Id` accepted and exposed
  via CORS), JSON access logs, Actuator (health/info public; rest ADMIN-only).
- No OpenAPI/Swagger dependency — **the source code is the contract** (catalog
  below is derived directly from controllers/DTOs).

## 3. Authentication & authorization

- `POST /api/auth/login` and `/api/auth/register` are public; everything else
  under `/api/**` requires `Authorization: Bearer <JWT>`.
- JWT: HS256, issuer `WindTurbineAPI`, audience `WindTurbineDashboard`,
  default lifetime **60 minutes**, claims `username`, `email`, `role`, `sub` =
  userId. **No refresh-token endpoint** — when the token expires the client must
  re-login (frontend implication: expiry-aware session handling + graceful 401
  redirect; `expiresAt` is returned in the auth response).
- Roles (hierarchy is conceptual only; checks are explicit lists):

| Endpoint group                       | VIEWER | OPERATOR | ADMIN  |
| ------------------------------------ | ------ | -------- | ------ |
| `/api/sensors/**`                    | ✓      | ✓        | ✓      |
| `/api/anomalies/logs/**`             | ✓      | ✓        | ✓      |
| `/api/dashboard/**`                  | ✓      | ✓        | ✓      |
| `/api/anomalies/results/**`          | —      | ✓        | ✓      |
| `/api/features/**`                   | —      | ✓        | ✓      |
| `/api/users/**`                      | —      | —        | ✓      |
| `/actuator/health`, `/actuator/info` | public | public   | public |

- Registration always assigns role **viewer**. Role upgrades happen via
  `PUT /api/users/{id}` (ADMIN), using numeric `roleId` (seeded: admin/operator/viewer).

### ⚠ Verified quirk: 403 arrives as 500

`@RestControllerAdvice` has a catch-all `Exception` handler that intercepts
`AccessDeniedException` before Spring Security's `RestAccessDeniedHandler` can
run. **Live-verified:** a VIEWER calling `GET /api/features/latest` receives
`500 {"detail":"An unexpected error occurred."}` instead of 403.
**Frontend implication:** role-gate in the UI (hide/disable what the role can't
access) rather than relying on the API's 403 semantics; treat 500 on role-gated
endpoints as a possible permission issue.

## 4. Entities & domain model

| Entity        | Table                                   | Key fields                                                                                                           | Notes                                                |
| ------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Role          | `roles`                                 | roleId, roleName (unique), description, createdAt                                                                    | Seeded: `admin`, `operator`, `viewer`                |
| User          | `users`                                 | userId, username (unique), email (unique), passwordHash, roleId FK, isActive, createdAt, lastLogin                   | login records lastLogin                              |
| Sensor        | `sensors`                               | sensorId, sensorType, channelName (unique), location, axis, samplingFreqHz, windowGroup, windowSeconds, featureCount | Static channel catalog (metadata, not live readings) |
| FeatureVector | `feature_vectors` (hypertable, PK=time) | time, scenarioLabel?, features `double[]`                                                                            | The ML model input                                   |
| AnomalyResult | `anomaly_results` (hypertable, PK=time) | time, reconstructionError, threshold, isAnomaly, modelVersion                                                        | Every inference                                      |
| AnomalyLog    | `anomaly_logs`                          | logId, time, reconstructionError, threshold, severity (LOW/MEDIUM/HIGH), createdAt                                   | Only anomalous results, severity derived by trigger  |

Enums: `SensorType` = ACCELEROMETER, TEMPERATURE, TACHOMETER, ANEMOMETER,
WIND_VANE · `WindowGroup` = BEARING, NACELLE, TOWER, SLOW ·
`Severity` = LOW, MEDIUM, HIGH · roles = viewer, operator, admin.

## 5. Endpoint catalog

Base URL (prod): `https://wind-turbine-api-523929779985.europe-west3.run.app`
All timestamps are ISO-8601 UTC instants (e.g. `2026-06-11T00:00:00Z`).
Content type: `application/json`; errors: `application/problem+json` (RFC 7807).

### Auth (public)

#### `POST /api/auth/register` → 201

```json
// request
{ "username": "j.doe", "email": "j@ex.com", "password": "Secret123" }
// response (201) — identical shape for login
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "username": "j.doe",
  "email": "j@ex.com",
  "role": "viewer",
  "expiresAt": "2026-06-11T14:48:51.065Z"
}
```

Validation: username 3–50 chars; valid email; password ≥8 chars with at least
one uppercase, one lowercase, one digit (regex
`^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).{8,}$`). 409 on duplicate email/username.

#### `POST /api/auth/login` → 200

Request `{ "email", "password" }`. 401 `{"detail":"..."}` on bad credentials or
inactive account (same message — no user enumeration).

### Sensors (VIEWER+)

- `GET /api/sensors` → `SensorDto[]`
- `GET /api/sensors/{id}` → `SensorDto` (404 if missing)

```json
{
  "sensorId": 1,
  "sensorType": "ACCELEROMETER",
  "channelName": "nacelle_acc_x",
  "location": "nacelle",
  "axis": "x",
  "samplingFreqHz": 5000.0,
  "windowGroup": "NACELLE",
  "windowSeconds": 1.0,
  "featureCount": 32
}
```

**Live state: `[]` — the production sensors table is currently empty.**

### Features (OPERATOR+)

- `GET /api/features/latest?limit=20` → `FeatureVectorDto[]` (limit 1–1000, default 20)
- `GET /api/features?start=...&end=...&scenario=...` → range query, `scenario` optional

```json
{ "time": "2026-05-21T11:29:59Z", "scenarioLabel": "normal", "features": [0.12, 3.4, ...] }
```

### Anomalies

- `GET /api/anomalies/results?start=...&end=...` (OPERATOR+) → `AnomalyResultDto[]`
  ```json
  {
    "time": "...",
    "reconstructionError": 4.2,
    "threshold": 3.01,
    "anomaly": true,
    "modelVersion": "v1"
  }
  ```
  Note: serialized property is **`anomaly`** (Java record `boolean anomaly`).
- `GET /api/anomalies/results/latest?limit=20` (OPERATOR+)
- `GET /api/anomalies/logs?severity=&start=&end=` (VIEWER+) — all params optional;
  invalid severity → 400 `"Invalid severity. Use: LOW, MEDIUM, or HIGH."`
- `GET /api/anomalies/logs/{id}` (VIEWER+) → 404 with
  `"Entity 'AnomalyLog' with key '99999' was not found."`

```json
{
  "logId": 6,
  "time": "2026-05-21T11:29:59Z",
  "reconstructionError": 455271.18,
  "threshold": 3.018,
  "severity": "HIGH",
  "createdAt": "2026-06-11T13:12:43Z"
}
```

### Dashboard (VIEWER+)

- `GET /api/dashboard/summary?start=&end=` — both optional, **default last 24 h**
- `GET /api/dashboard/model-stats?start=&end=` — same defaults

```json
{
  "anomalySummaries": [
    { "severity": "HIGH", "totalCount": 1, "avgScore": 455271.18, "maxScore": 455271.18 }
  ],
  "modelStats": {
    "totalInferences": 1,
    "anomalyCount": 1,
    "normalCount": 0,
    "avgError": 455271.18,
    "maxError": 455271.18,
    "anomalyRate": 1.0
  }
}
```

`anomalySummaries` only contains severities that occurred (sparse list).

### Users (ADMIN)

- `GET /api/users` → `UserDto[]`; `GET /api/users/{id}`
- `PUT /api/users/{id}` — partial update `{ username?, email?, active?, roleId? }`
- `DELETE /api/users/{id}` → 204

```json
{
  "userId": 1,
  "username": "admin",
  "email": "a@ex.com",
  "roleName": "admin",
  "active": true,
  "createdAt": "...",
  "lastLogin": "..."
}
```

### Actuator

- `GET /actuator/health` (public) → `{"groups":["liveness","readiness"],"status":"UP"}` — live-verified
- `GET /actuator/info` (public); other actuator endpoints ADMIN-only.
- Prometheus metrics exist but are intended for the internal management port.

## 6. Error contract (RFC 7807)

All errors are `application/problem+json`:

```json
{ "title": "Bad Request", "status": 400, "detail": "Start date must be before end date.",
  "instance": "/api/anomalies/logs", "errors": ["field: message", ...] }
```

| Status | Trigger                                                                             |
| ------ | ----------------------------------------------------------------------------------- |
| 400    | Bean validation (`errors` array present), invalid range/limit/severity, domain rule |
| 401    | Missing/expired/invalid JWT (`"Authentication is required."`), bad credentials      |
| 403    | _Intended_ for role denial, but see §3 — currently surfaces as 500                  |
| 404    | Entity not found (typed message)                                                    |
| 409    | Duplicate email/username on register                                                |
| 500    | Unexpected + role-denied (quirk)                                                    |

## 7. Pagination / filtering / sorting

- **No page-based pagination anywhere.** Patterns are: latest-N (`limit` 1–1000)
  and time-range (`start`/`end`, start must be strictly before end).
- Filtering: `severity` on logs; `scenario` on features.
- Sorting: fixed server-side (time DESC). No sort params.
- **Frontend implication:** the natural navigation primitive is a _time-range
  selector_, not page numbers. Client-side sorting/filtering of fetched windows
  is our job.

## 8. Live production state (probed 2026-06-11)

- Service healthy (`UP`), cold-start latency noticeable (Cloud Run).
- Data is **sparse**: 1 anomaly result + 1 anomaly log (HIGH, 2026-05-21),
  0 sensors, dashboard 24h-window typically all zeros.
- A probe account was created during analysis:
  `claude_probe / claude.probe@example.com` (viewer) — delete via admin if unwanted.

**Frontend implication:** empty/sparse states are not an edge case here, they are
the _launch state_. Every screen must be designed empty-first (informative
zero-data panels, no fake data), and must still scale to 1000-point windows.

## 9. Other frontend-relevant facts

- CORS allow-list is env-driven (`CORS_ALLOWED_ORIGINS`, default
  `http://localhost:3000`) with credentials allowed; the deployed frontend
  origin must be added to the backend env. Allowed headers include
  `X-Correlation-Id`; sending one correlates client logs with server logs.
- JSON `default-property-inclusion: non_null` — **null fields are omitted**
  (e.g. `lastLogin`, `scenarioLabel`, `location`, `axis` may be absent →
  all optional in TS types).
- Responses are gzip-compressed; HTTP/2 enabled.
- `feature_vectors.features` is an unbounded double array; `featureCount` on the
  sensor catalog hints at per-channel dimensionality. Treat as opaque vector,
  visualize as heat-strip/sparkline rather than naming individual features.
- 90-day retention: time pickers should cap lookback at 90 days.
- Severity classification thresholds (for visual encoding): ratio = error/threshold;
  `<1.5` LOW, `1.5–2.0` MEDIUM, `≥2.0` HIGH. The ratio itself is a meaningful,
  displayable "how far past the line" number.
