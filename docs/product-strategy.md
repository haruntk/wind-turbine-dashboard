# Product Strategy — WindGuard Wind Turbine Condition Monitor

> Product name: **WindGuard** (originally shipped under the working name
> VIGIA; rebranded 2026-06 — see docs/brand-migration.md) — a condition
> intelligence platform for a single instrumented wind turbine running an LSTM
> autoencoder anomaly-detection pipeline.

## 1. What this product actually is

The backend stores model inferences (reconstruction error vs. threshold),
derived anomaly events with severity, the feature vectors the model consumed,
and a static sensor-channel catalog. There is no turbine control, no live
SCADA stream, no fleet.

Therefore the honest product is **not** a generic "wind farm dashboard". It is a
**turbine health surveillance console**: a place where an engineer asks
_"Is the machine behaving like itself? When did it stop? How bad? What did the
model see?"_

We deliberately do NOT build: power-production KPIs, weather widgets, fleet
maps, or anything the API cannot back with real data. (A map/digital-twin of a
single turbine with zero geo data in the API would be decoration, not
information — rejected on the project's own "never animate for decoration"
rule. The twin we _do_ build is a schematic sensor-placement diagram, because
`sensors.location/axis/windowGroup` genuinely describes turbine anatomy.)

## 2. Users & personas

| Persona                          | Role in app | Goal                                                                                        | Critical moments                   |
| -------------------------------- | ----------- | ------------------------------------------------------------------------------------------- | ---------------------------------- |
| **Reliability engineer "Derya"** | OPERATOR    | Confirm/dismiss model alarms, inspect error-vs-threshold traces, drill into feature vectors | Morning triage; after a HIGH event |
| **Site manager "Jonas"**         | VIEWER      | Know current health and trend at a glance; report upward                                    | Daily glance, weekly summary range |
| **Platform admin "Aiko"**        | ADMIN       | Manage accounts/roles, watch API health                                                     | Onboarding teammates, role changes |

Role-based UX (verified against API ACLs):

- VIEWER sees: health overview, anomaly event log, severity analytics.
- OPERATOR adds: raw inference results (error/threshold series), feature-vector explorer.
- ADMIN adds: user management, service status.
  The UI must hide what the role can't access (backend returns 500, not 403 — see backend-analysis §3).

## 3. Problems solved

1. **Signal triage** — anomaly logs are just rows; the console turns them into a
   severity-ranked, time-anchored event timeline with the error/threshold ratio
   ("2.4× threshold") as the headline number.
2. **Model trust** — operators won't act on a black box. Showing reconstruction
   error vs. threshold over time, anomaly rate, and model version makes the
   model auditable.
3. **Context recovery** — "what did the model see?" → feature-vector heat-strips
   around an event time.
4. **Access governance** — admin manages who can see what.

## 4. Core workflows (priority order)

1. **Glance**: open app → health verdict for selected window (default 24h):
   anomaly rate, severity mix, worst event, error trend. One screen, no clicks.
2. **Triage**: events list filtered by severity/time → event detail (ratio,
   threshold context, neighboring inferences, surrounding feature vectors).
3. **Investigate** (OPERATOR): error/threshold chart over arbitrary range;
   feature-vector explorer with scenario filter.
4. **Administer** (ADMIN): user list, role editing, deactivate, delete; API
   health strip.
5. **Reference**: sensor channel catalog grouped by turbine location (nacelle,
   tower, bearing, slow channels).

## 5. Information hierarchy

- **Hero**: machine state verdict + severity ring (counts by severity in window).
- **Primary**: reconstruction-error timeline against threshold — the single
  most truthful visualization this system can offer.
- **Secondary**: event log, model statistics, sensor anatomy.
- **Tertiary**: users/admin, account/session.

## 6. UX goals & design principles

1. **Empty-first**: production has ~1 event today. Zero-data panels must teach
   ("no inferences in this window — widen the range"), never look broken.
2. **Time range is the steering wheel**: one global range control (24h default,
   90-day max per retention) drives every query; no pagination metaphors.
3. **Severity is a language**: LOW/MEDIUM/HIGH get fixed colors, shapes and
   ratio semantics used identically everywhere.
4. **Quantified honesty**: always show the ratio (error ÷ threshold), not vibes.
5. **Calm surface, alert details**: a monitoring tool people keep open should be
   visually quiet until something is wrong.
6. **Session dignity**: 60-min JWT with no refresh → visible session countdown
   near expiry, soft re-login that preserves the screen you were on.

## 7. Feature prioritization

| P   | Feature                                                       | Backed by                      |
| --- | ------------------------------------------------------------- | ------------------------------ |
| P0  | Auth (login/register), session expiry handling                | /api/auth                      |
| P0  | Overview: verdict, severity ring, model stats, error timeline | /api/dashboard, /api/anomalies |
| P0  | Anomaly event log + detail with ratio gauge                   | /api/anomalies/logs            |
| P0  | Global time-range control (presets + custom, 90d cap)         | all range endpoints            |
| P1  | Inference explorer: error vs threshold chart (OPERATOR)       | /api/anomalies/results         |
| P1  | Feature-vector heat-strip explorer (OPERATOR)                 | /api/features                  |
| P1  | Sensor anatomy page (schematic turbine + channel table)       | /api/sensors                   |
| P1  | User management (ADMIN)                                       | /api/users                     |
| P2  | Service health strip (ADMIN/footer)                           | /actuator/health               |
| P2  | Wind-flow ambient layer (intensity tied to anomaly rate)      | dashboard stats                |

Non-goals: fleet view, control actions, alarm acknowledgement (no API), maps,
mock-data demo modes.
