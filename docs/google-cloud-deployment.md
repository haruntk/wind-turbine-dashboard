# Deploying WindGuard to Google Cloud

The app is a fully static SPA (`vite build` → `dist/`). All three options below
work; they differ in cost, complexity and how well they fit the existing setup
(the backend already runs on Cloud Run in `europe-west3`).

**Prerequisite for every option** — the backend must allow the new frontend
origin. Update the Cloud Run service env var on the _backend_:

```bash
gcloud run services update wind-turbine-api \
  --region europe-west3 \
  --update-env-vars CORS_ALLOWED_ORIGINS="http://localhost:3000,https://<your-frontend-url>"
```

Common build step (locally or in CI):

```bash
npm ci
npm run build        # emits dist/
```

`VITE_API_BASE_URL` is baked at build time from the **environment profile**:
`npm run build` runs in the `production` mode and reads `.env.production`
(committed, points at the Cloud Run API). Local development uses
`.env.development` (`npm run dev` → `http://localhost:8080`) and never affects
builds. To deploy against a different API, either edit `.env.production` or
override per-build:

```bash
# one-off override (PowerShell):  $env:VITE_API_BASE_URL="https://other-api"; npm run build
# one-off override (bash):        VITE_API_BASE_URL="https://other-api" npm run build
# Docker (Option A):              --build-arg VITE_API_BASE_URL="https://other-api"
```

---

## Option A — Cloud Run (containerized nginx)

The repo includes a ready `Dockerfile` + `nginx.conf` (SPA fallback, immutable
asset caching, gzip).

```bash
gcloud auth login
gcloud config set project <PROJECT_ID>

# Build remotely and deploy in one step (no local Docker needed):
gcloud run deploy windguard-dashboard \
  --source . \
  --region europe-west3 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 256Mi \
  --min-instances 0 --max-instances 2
```

The command prints the service URL (`https://windguard-dashboard-….run.app`) — add
it to the backend's `CORS_ALLOWED_ORIGINS` (see prerequisite).

- **Pros:** same platform/region/tooling as the backend; full control of
  headers and caching; easy custom domains; can later add an nginx proxy path
  to the API (same-origin, killing CORS entirely).
- **Cons:** heaviest option for static files — a container, cold starts
  (~1 s for nginx, minor), and per-request CPU billing.
- **Cost:** ~free at low traffic (2 M requests/month free tier); pennies after.

## Option B — Firebase Hosting (recommended)

```bash
npm install -g firebase-tools
firebase login
firebase init hosting        # choose/create project; public dir: dist; SPA rewrite: Yes
npm run build
firebase deploy --only hosting
```

`firebase init` writes `firebase.json`; ensure it contains:

```json
{
  "hosting": {
    "public": "dist",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "rewrites": [{ "source": "**", "destination": "/index.html" }],
    "headers": [
      {
        "source": "/assets/**",
        "headers": [{ "key": "Cache-Control", "value": "public,max-age=31536000,immutable" }]
      }
    ]
  }
}
```

- **Pros:** purpose-built for SPAs — global CDN, free TLS, SPA rewrites,
  preview channels (`firebase hosting:channel:deploy pr-42`), instant
  rollbacks, zero cold starts. Simplest operationally.
- **Cons:** separate product surface from Cloud Run (one more console); build
  still happens on your machine/CI.
- **Cost:** free tier 10 GB storage / 360 MB-day transfer — effectively $0 for
  this app.

## Option C — Cloud Storage + Cloud CDN + Load Balancer

```bash
# bucket as website backend
gcloud storage buckets create gs://windguard-dashboard --location=europe-west3 \
  --uniform-bucket-level-access
gcloud storage buckets add-iam-policy-binding gs://windguard-dashboard \
  --member=allUsers --role=roles/storage.objectViewer
npm run build
gcloud storage rsync dist gs://windguard-dashboard --recursive --delete-unmatched-destination-objects
gcloud storage buckets update gs://windguard-dashboard \
  --web-main-page-suffix=index.html --web-error-page=index.html

# CDN + HTTPS requires an external Application Load Balancer:
gcloud compute backend-buckets create windguard-backend --gcs-bucket-name=windguard-dashboard --enable-cdn
gcloud compute url-maps create windguard-lb --default-backend-bucket=windguard-backend
gcloud compute ssl-certificates create windguard-cert --domains=<your-domain>
gcloud compute target-https-proxies create windguard-proxy --url-map=windguard-lb --ssl-certificates=windguard-cert
gcloud compute forwarding-rules create windguard-https --global --target-https-proxy=windguard-proxy --ports=443
```

- **Pros:** maximal CDN control, scales infinitely, cheap storage.
- **Cons:** by far the most moving parts; the `--web-error-page=index.html`
  SPA fallback serves deep links with **HTTP 404 status**; the load balancer
  has a fixed cost (~$18/month) that dwarfs everything else here.
- **Cost:** storage/egress cents — but ~$18/month for the HTTPS LB.

## Recommendation

**Firebase Hosting (Option B).** For a static SPA it gives the best result
(global CDN, TLS, rewrites, previews, rollbacks) with the least operational
surface and a $0 bill at this scale. Choose Cloud Run (A) instead if you want
everything on one platform or plan to proxy `/api/*` through the frontend
origin to eliminate CORS. Avoid C unless you already operate a global load
balancer.

### Post-deploy checklist

1. Add the deployed origin to backend `CORS_ALLOWED_ORIGINS` (exact scheme+host).
2. Open the app → register → verify Overview loads live data.
3. Confirm deep links work (e.g. `/anomalies/6` direct in a fresh tab).
4. Optionally delete the analysis probe account (`claude_probe`) via the admin
   Access page once an admin account exists.
