# Brand Migration — VIGIA → WindGuard

Completed 2026-06-11. Full audit of every occurrence of the old name and every
brand surface, with the migration applied in the same change set.

## 1. Application surfaces

| Surface               | Change                                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tab title             | `index.html` → `WindGuard · Turbine Condition Monitor`                                                                                              |
| Per-route page titles | New `useDocumentTitle` hook in every page: "Overview · WindGuard", "Anomaly events · WindGuard", "Event #6 · WindGuard", …                          |
| Meta description      | Rewritten for WindGuard                                                                                                                             |
| Favicon               | New `public/favicon.svg` (rotor + tower mark, hairline engineering style) wired via `<link rel="icon">`                                             |
| Open Graph / social   | Added `og:type`, `og:site_name`, `og:title`, `og:description`, `og:image` (`/og-cover.jpg`), `twitter:card`, `twitter:title`, `twitter:description` |
| Theme color           | Added `<meta name="theme-color" content="#0b1220">`                                                                                                 |
| Nav rail brand        | `WINDGUARD` wordmark next to the turbine glyph                                                                                                      |
| Rail footer           | New brand line: "WindGuard · wind asset intelligence"                                                                                               |
| Auth pages            | Card brand block now reads WINDGUARD (login + register)                                                                                             |
| Logo glyph            | The bespoke `TurbineMark` rotor SVG carries over unchanged — it was always the product mark, only the wordmark changed                              |
| Loading screens       | Route fallback gains the rotating WindGuard mark (see windguard-evolution.md)                                                                       |

## 2. Code identifiers

| Item                 | Old                            | New                       |
| -------------------- | ------------------------------ | ------------------------- |
| npm package name     | `vigia-wind-turbine-dashboard` | `windguard-dashboard`     |
| UI prefs storage key | `vigia-ui`                     | `windguard-ui`            |
| Session storage key  | `vigia-session`                | `windguard-session`       |
| Token header comment | "VIGIA design tokens"          | "WindGuard design tokens" |

**Storage migration:** `src/shared/lib/legacyStorage.ts` runs before any store
initializes (first import in `main.tsx`); it copies `vigia-*` values to the
`windguard-*` keys once and deletes the legacy keys, so existing users keep
their session and preferences across the rebrand. The pre-paint theme script in
`index.html` also falls back to the legacy key to avoid a one-visit theme flash.

## 3. Documentation

All docs updated in place: `README.md`, `product-strategy.md` (records the
rename and keeps the original naming history), `design-system.md`,
`frontend-architecture.md`, `review.md`, `google-cloud-deployment.md`
(service/bucket/LB resource examples renamed `vigia-*` → `windguard-*`).

## 4. Not renamed (intentionally)

- **Backend** identifiers (JWT audience `WindTurbineDashboard`, Cloud Run
  service `wind-turbine-api`) — backend-owned; renaming them is a backend
  deploy decision and the JWT audience is part of the live token contract.
- **Repo folder name** `wind-turbine-dashboard` — renaming the directory/remote
  is a Git hosting operation, listed here as a follow-up if desired.
- CSS class names (`.auth-brand`, etc.) — generic, not brand-bearing.

## 5. Post-deploy follow-ups

1. `og:image` must be an **absolute URL** for most crawlers. After deploying,
   replace `/og-cover.jpg` in `index.html` with
   `https://<your-domain>/og-cover.jpg`.
2. If a previously deployed VIGIA build is cached by users, the storage
   migration handles their next visit automatically; no action needed.
3. Optional: rename the GitHub repo and Cloud Run service to `windguard-*`
   (commands in google-cloud-deployment.md already use the new names).
