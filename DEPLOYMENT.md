# Deploying Shortly

This guide deploys Shortly with:

- **Database:** [Neon](https://neon.tech) (serverless PostgreSQL)
- **Backend API:** [Render](https://render.com) (Node web service)
- **Frontend:** [Vercel](https://vercel.com) (Vite static build + `/api` rewrite)
- **Payments:** Razorpay Subscriptions (₹99/month)
- **Optional:** Google OAuth, a custom short-link subdomain such as `go.yourdomain.com`

The recommended topology is:

```
Browser ──▶ https://shortly.example.com (Vercel, React SPA)
                │  /api/*  rewritten by vercel.json
                ▼
            https://shortly-api.onrender.com (Express API)
                │
                ├──▶ Neon PostgreSQL
                └──▶ Razorpay API

Short links:  https://go.example.com/<slug> ──▶ 302 to destination
              (or https://shortly-api.onrender.com/<slug> without a custom domain)

Razorpay webhooks ──▶ https://shortly-api.onrender.com/api/billing/webhook
```

Because the browser calls `/api` on the **Vercel** domain and Vercel rewrites it to Render, the session cookie is a normal first-party cookie on the frontend domain. That keeps `COOKIE_SAMESITE=lax` working without third-party-cookie caveats. Short links live on the API host because `GET /:slug` is served by Express.

Nothing in this repository is committed yet (`frontend/vercel.json` still contains the placeholder `YOUR-RENDER-SERVICE.onrender.com`). Put the project in a GitHub/GitLab repository or deploy with the Render and Vercel CLIs; either way, finish the steps below **before** sharing the site.

---

## 1. Database on Neon

1. Create a Neon account and a project (PostgreSQL 16+).
2. In the project dashboard open **Connect** and copy a connection string. It looks like:
   `postgresql://user:password@ep-xxxx.region.aws.neon.tech/shortly?sslmode=require`
3. Use the **direct (unpooled)** connection string for `DATABASE_URL`. Prisma migrations are safest over a direct connection, and the API holds a small Prisma pool. If you prefer Neon's pooled `-pooler` host at runtime, add `directUrl = env("DIRECT_URL")` to `datasource db` in `backend/prisma/schema.prisma` and give the Render service both `DATABASE_URL` (pooled) and `DIRECT_URL` (direct); `prisma migrate deploy` then uses `DIRECT_URL`. The current schema uses only `DATABASE_URL`.
4. Create the tables by applying the committed migration from your machine (or let Render apply it at startup — see step 2, where `npm start` runs `prisma migrate deploy`):

   ```bash
   cd backend
   DATABASE_URL="postgresql://…neon.tech/shortly?sslmode=require" npx prisma migrate deploy
   ```

   PowerShell:

   ```powershell
   cd backend
   $env:DATABASE_URL = "postgresql://…neon.tech/shortly?sslmode=require"
   npx prisma migrate deploy
   ```

   Expected output mentions the migration `20261223000000_init` applied.

> Do **not** run `npm run seed` against the Neon database used in production. The demo account has a fixed public password, and the seed refuses to run when `NODE_ENV=production` unless `ALLOW_PROD_SEED=true`. If you want a staging database with sample data, use a separate Neon branch/project and only run the seed when you understand it resets the demo account.

---

## 2. Backend on Render

### 2.1 Create the web service

**Option A — Blueprint (fastest):** the repository root contains `render.yaml`. In Render choose **New → Blueprint**, pick this repository, and when prompted paste your Neon `DATABASE_URL`. Render creates the service with the settings below and generates `JWT_SECRET` and `IP_HASH_SALT` for you. After the first deploy, add `API_BASE_URL`, `SHORT_BASE_URL` and `CLIENT_URL` in **Environment** (section 2.2), then redeploy.

**Option B — manual Web Service:** Render Dashboard → **New → Web Service** → connect the repository, then use:

- **Root Directory:** `backend` (must not be left at the repository root)
- **Runtime:** Node
- **Build Command:** `npm ci`
- **Pre-Deploy Command:** leave blank (optional); migrations already run from `npm start`
- **Start Command:** `npm start`
- **Health Check Path:** `/health`
- **Node version:** 20 or newer (set `NODE_VERSION` = `22`; `backend/package.json` declares `engines.node >= 20`)

Create the service and note its URL: `https://<your-service>.onrender.com`.

Why this works with a production install: `prisma` is a regular dependency, so `npm ci` installs it even when `NODE_ENV=production` skips dev dependencies, and `postinstall` can run `prisma generate`. `npm start` runs `prisma migrate deploy && node src/server.js`, so pending migrations are applied on every boot and a fresh Neon database gets its tables automatically. `npm run build` is not needed on Render.

> Upgrading an older deployment? If your Render build command is still `yarn install` or default, change it to `npm ci`, set Start Command to `npm start`, and make sure the service is on the latest commit from `main` (`render.yaml` and the dependency changes live there).

### 2.2 Environment variables

Open **Environment** on the Render service and add:

| Key | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon connection string from step 1 (`…?sslmode=require`) |
| `JWT_SECRET` | Random 48-byte hex, e.g. output of `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `IP_HASH_SALT` | Another independent random string |
| `CLIENT_URL` | `https://<your-project>.vercel.app` (your production Vercel URL, or custom frontend domain). One origin only, no trailing slash. |
| `API_BASE_URL` | `https://<your-service>.onrender.com` (or your custom API domain) |
| `SHORT_BASE_URL` | `https://<your-service>.onrender.com` now; later `https://go.yourdomain.com` if you add a custom short domain |
| `COOKIE_SAMESITE` | `lax` |
| `COOKIE_SECURE` | `true` |
| `TRIAL_DAYS` | `14` |
| `TRIAL_LINK_LIMIT` | `25` |
| `RAZORPAY_KEY_ID` | Razorpay key id (test key first; live key at launch) |
| `RAZORPAY_KEY_SECRET` | Matching Razorpay key secret |
| `RAZORPAY_PLAN_ID` | Plan id (`plan_…`) for the ₹99/month recurring plan from the **same mode** as the keys |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook secret you configure in Razorpay (see step 4) |
| `PAYMENTS_MOCK` | `false` (ignored in production; leaving it unset is equally fine) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_CALLBACK_URL` | Optional, see step 6 |
| `LOG_REQUESTS` | `false` (set `true` temporarily while debugging) |
| `REDIS_URL` | Optional and currently unused; omit unless you add shared caching later |

Do **not** set `PORT`; Render injects it and the app listens on `process.env.PORT`. Do not upload `backend/.env`; Render's environment panel is the source of truth in production.

### 2.3 Deploy and verify

1. Trigger the deploy. Watch logs for a line like:
   `[shortly] API listening on http://localhost:10000 (env=production, short=https://…, client=https://…, payments=razorpay, googleAuth=off)`
   - `payments=mock` in production would be a misconfiguration (`PAYMENTS_MOCK` is ignored in production; it only prints a warning), `payments=not configured` means at least one of `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` or `RAZORPAY_PLAN_ID` is missing.
   - If `JWT_SECRET` is missing in production, the process exits at startup by design.
2. Check the health endpoint:

   ```bash
   curl -i https://<your-service>.onrender.com/health
   ```

   Expect `200` with `{"ok":true,"service":"shortly-api","time":"…"}`.
3. Check the public config:

   ```bash
   curl -s https://<your-service>.onrender.com/api/config
   ```

   Expect `shortBaseUrl` equal to `SHORT_BASE_URL`, `paymentsMock: false`, and `razorpayConfigured: true` once Razorpay variables are set.
4. Check a missing link: `curl -i https://<your-service>.onrender.com/does-not-exist` should return the friendly `404` HTML page, and `/api/nope` should return JSON `404 NOT_FOUND`.

CORS: the API only allows `CLIENT_URL` (plus `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173` when `NODE_ENV` is not `production`). In the recommended setup requests are same-origin through Vercel's rewrite, so CORS is mostly a safety net; set `CLIENT_URL` to your final frontend domain before launch.

---

## 3. Frontend on Vercel

### 3.1 Point `vercel.json` at the Render service

Edit `frontend/vercel.json` and replace `YOUR-RENDER-SERVICE` with the Render hostname (no protocol, no trailing slash):

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://shortly-api.onrender.com/api/:path*"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

The first rule proxies every `/api/*` request (including `/api/auth/*` and `/api/billing/*`) to Render. The second makes SPA routes (`/dashboard`, `/links`, `/analytics`, `/qr`, `/billing`, `/settings`, `/auth/callback`, …) resolve to `index.html`. The `/api` rule must stay before the catch-all.

### 3.2 Create the Vercel project

1. Vercel Dashboard → **Add New → Project** → import the repository.
2. Settings:
   - **Root Directory:** `frontend`
   - **Framework Preset:** Vite
   - **Install Command:** `npm install` (or `npm ci`)
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Environment variables: leave `VITE_API_BASE_URL` **unset** (or empty). The app then calls `/api` on its own origin, which Vercel rewrites to Render.
4. Deploy. Note the production URL, e.g. `https://shortly-xxxx.vercel.app`.
5. Go back to Render → Environment and set `CLIENT_URL` to this exact origin (e.g. `https://shortly-xxxx.vercel.app`), with no trailing slash. Save; Render restarts/redeploys the service. If you used a different final domain, update Render again after attaching it.

If you deploy with the Vercel CLI instead of Git integration, run `npx vercel --prod` from `frontend/` and pass the project settings above (or use the dashboard).

### 3.3 Verify the full path

1. `curl -i https://shortly-xxxx.vercel.app/api/health` should return the Render health JSON.
2. Open the Vercel URL, sign up a fresh account, and confirm the 14-day trial starts.
3. Refresh a deep route such as `/links`: it must render the app (not a Vercel 404).
4. In browser devtools → Application → Cookies, confirm `shortly_session` is set for the Vercel domain with `HttpOnly`, `Secure` and `SameSite=Lax`.
5. Call a protected endpoint after login (`/api/auth/me`) and confirm `200` with `entitlements`.

### Alternative: no rewrite (direct API calls)

If you prefer the browser to call Render directly, set `VITE_API_BASE_URL=https://<your-service>.onrender.com/api` in Vercel and rebuild. Then:

- Render `CLIENT_URL` = your frontend origin (CORS).
- Render `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true` (the API sets `Secure` automatically when `SameSite=none`).
- Google OAuth callback must use the Render URL (see step 6).
- Keep in mind browsers with third-party-cookie restrictions (notably Safari) may not send the session cookie in this mode. The Vercel rewrite setup is recommended.

---

## 4. Razorpay subscriptions (₹99/month)

Start in **test mode**. Test and live modes have separate keys, separate plans and separate webhooks; redo steps 2–4 when switching to live.

### 4.1 Create the plan

1. Razorpay Dashboard → **Subscriptions → Plans → Create Plan** (test mode).
2. Plan name: `Shortly Pro Monthly`; description: `Unlimited short links and QR codes`; amount: **₹99** (9900 paise); currency **INR**; billing interval **monthly**, every 1 month.
3. Copy the plan id (`plan_…`) into Render's `RAZORPAY_PLAN_ID`.

The backend creates each subscription with `plan_id`, `quantity: 1`, `customer_notify: 1`, `total_count: 120` (10 years of monthly cycles), and notes `{userId, email}` so webhooks can map the subscription back to the user even if the initial activation callback is missed.

### 4.2 API keys

Razorpay Dashboard → **Account & Settings → API Keys** → generate test keys. Put the key id (`rzp_test_…`) and key secret into `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` on Render. Save and let the service restart.

Flow in real mode:

1. Billing page → **Upgrade / Continue with Pro** → `POST /api/billing/checkout` creates the Razorpay subscription and returns `keyId` + `subscriptionId`.
2. The frontend loads `https://checkout.razorpay.com/v1/checkout.js` and opens Razorpay Checkout with that `subscription_id`.
3. On success Checkout returns `razorpay_payment_id`, `razorpay_subscription_id`, `razorpay_signature`; the frontend posts them to `POST /api/billing/verify`.
4. The API verifies `HMAC_SHA256(payment_id + "|" + subscription_id, key_secret)` and grants Pro for 30 days immediately.
5. Razorpay webhooks and renewals keep the subscription state in sync.

Never put Razorpay keys in the frontend, `VITE_*` variables, or the repository.

### 4.3 Webhook

1. Razorpay Dashboard → **Account & Settings → Webhooks → Add New Webhook** (test mode).
2. **Webhook URL:** `https://<your-service>.onrender.com/api/billing/webhook` — send it directly to Render (don't use the Vercel rewrite or preview URLs).
3. **Secret:** generate a strong random string; enter it in Razorpay and in Render's `RAZORPAY_WEBHOOK_SECRET`. Save Render's environment first or pause webhook deliveries until the secret is set — the endpoint answers `503 WEBHOOK_NOT_CONFIGURED` if the secret is missing, and non-2xx responses are retried by Razorpay.
4. Subscribe to these events:
   - `subscription.authenticated`
   - `subscription.activated`
   - `subscription.charged`
   - `subscription.resumed`
   - `subscription.cancelled`
   - `subscription.completed`
   - `subscription.expired`
   - `subscription.halted`
   - `subscription.paused`
   - `subscription.pending` (optional; mapped to `PENDING` like paused)
5. The handler verifies `x-razorpay-signature` against the **raw** request body (mounted before `express.json()`), deduplicates by `x-razorpay-event-id` (fallback: body `id`) using the `WebhookEvent` table, and runs state changes in a Prisma transaction. Active events (`authenticated`, `activated`, `charged`, `resumed`) set Pro and extend `accessUntil` to the later of the current value and the event period end. Cancelled/completed/expired/halted/paused only update the subscription status; they never shorten paid time.

Security notes:

- Anyone can POST to the webhook path, but requests without a valid HMAC are rejected with `400 INVALID_WEBHOOK_SIGNATURE`.
- If the same event is delivered twice, the second delivery returns `200 {"received":true}` without applying effects again.
- The webhook route bypasses the session cookie requirement and the general API rate limiter.
- If processing fails (e.g., database hiccup) the API returns `500`, and Razorpay retries later.

### 4.4 Cancel at period end

`POST /api/billing/cancel` calls `razorpay.subscriptions.cancel(subscriptionId, true)` (cancel at cycle end), sets the local subscription status to `CANCELLING`, and keeps Pro access until `accessUntil`. The frontend shows "Cancels on …" and the Billing page explains that the workspace becomes read-only after that date. If the user already has no active plan, the API returns `400 NOT_ACTIVE`; double-cancel returns `409 ALREADY_CANCELLING`.

### 4.5 Test-mode checklist (before going live)

- [ ] With test keys, Billing shows "Upgrade to Pro" and opens Razorpay Checkout (test mode).
- [ ] Pay with a Razorpay test card/UPI; Checkout closes and Billing shows "Shortly Pro is active." with the period end date.
- [ ] Billing → payment history shows the payment id.
- [ ] Razorpay Dashboard → Webhooks shows `subscription.authenticated` / `activation` / `charged` deliveries with `2xx` responses. (If the verify callback already activated Pro, the webhook still records the subscription as active and doesn't shorten access.)
- [ ] Resend a webhook event from the Razorpay dashboard: delivery is still `2xx` and access/payment history does not change twice.
- [ ] Pause the webhook temporarily or test a bad signature with `curl` and confirm `400 INVALID_WEBHOOK_SIGNATURE`.
- [ ] Cancel at period end: status becomes `CANCELLING`, access remains until `accessUntil`. To test expiry, set `accessUntil` in the past on a staging row (or wait for the period) and confirm the account becomes read-only while existing short links still redirect (`302`), creating returns `403 TRIAL_EXPIRED` and Billing offers Pro again.
- [ ] Check `npm run seed` was never run against this database.

### 4.6 Switch to live mode

1. Complete Razorpay KYC/activation for live payments.
2. Create the plan again in **live mode** (₹99, monthly) → `plan_…`.
3. Generate **live** API keys → `rzp_live_…`.
4. Create the **live** webhook with a fresh strong secret (don't reuse the test secret) and the same event list.
5. Replace `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_PLAN_ID`, `RAZORPAY_WEBHOOK_SECRET` on Render. Keep `PAYMENTS_MOCK=false`/unset.
6. Do one real small test purchase (₹99) with a real payment method, confirm Pro activates, the webhook is delivered, Billing shows the payment, and cancel it. Refund through the Razorpay dashboard if desired.
7. Watch Render logs and Razorpay webhook delivery logs for the first real renewals.

---

## 5. Custom short-link domain (optional)

Short links are served by the Express API at `GET /:slug`.

1. In Render → your service → **Settings → Custom Domains**, add `go.yourdomain.com` and create the DNS record Render shows (usually a `CNAME` to `<your-service>.onrender.com`). Wait for Render to issue the TLS certificate.
2. Set `SHORT_BASE_URL=https://go.yourdomain.com` on Render and redeploy.
3. Verify: `curl -I https://go.yourdomain.com/<an-existing-slug>` returns `302` to the destination, and `/api/config` now returns `shortBaseUrl: "https://go.yourdomain.com"`.

Notes:

- Short links shown/copied in the UI and encoded in QR codes are generated from `SHORT_BASE_URL` at response time. Previously shared links on the old host keep working only as long as that old host still reaches this API (for example, keep the `onrender.com` hostname or attach both domains).
- Do not attach `go.yourdomain.com` to Vercel: Vercel would serve the SPA `index.html` for `/<slug>` instead of the API redirect. If you want short links on the Vercel domain, add a Vercel rewrite that sends non-`/api` paths to Render, but that is not configured here.
- You can also attach a custom domain to the Render service itself (e.g. `api.yourdomain.com`) and use it for `API_BASE_URL`, `SHORT_BASE_URL` and the Google callback. Keep the Vercel rewrite destination in sync with that hostname.

A custom frontend domain (e.g. `shortly.yourdomain.com`) can be added in Vercel → Domains. Update Render's `CLIENT_URL` to the new origin, and update `GOOGLE_CALLBACK_URL` if OAuth is enabled. Redirect the old `vercel.app` domain to the custom one.

---

## 6. Google OAuth (optional)

Google authentication is hidden unless both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set on Render. The login/signup buttons link to `/api/auth/google` on the frontend origin.

1. Google Cloud Console → create/select a project.
2. **APIs & Services → OAuth consent screen**: configure an External app, add your domain, scopes `userinfo.email` and `userinfo.profile`, and add test users while in testing mode.
3. **Credentials → Create Credentials → OAuth client ID → Web application**.
4. **Authorized redirect URIs** — add the exact URL that handles the callback:
   - With the recommended Vercel rewrite setup:
     `https://<your-frontend-domain>/api/auth/google/callback`
   - With direct API calls (no rewrite): `https://<your-service>.onrender.com/api/auth/google/callback`
5. Set on Render:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_CALLBACK_URL=https://<your-frontend-domain>/api/auth/google/callback` (matching the redirect URI above)

Why the frontend URL? Vercel rewrites `/api/auth/google/callback` to Express, and Express sets the `shortly_session` cookie on the response. The browser stores that cookie for the host it requested — the Vercel domain — so subsequent same-origin `/api` calls include it. If you let the callback hit Render directly, the cookie lands on the Render host and the Vercel frontend will appear logged out. The backend default callback is `${API_BASE_URL}/api/auth/google/callback`, so with the rewrite setup you must set `GOOGLE_CALLBACK_URL` explicitly as shown.

How the account mapping works: Google login finds a user by `googleId`; otherwise it links by verified email (unless that email already belongs to a different Google account); otherwise it creates a new user with a fresh 14-day trial (`plan=FREE`). The callback redirects to `${CLIENT_URL}/auth/callback`, and the frontend sends the user to the dashboard. Failures redirect to `${CLIENT_URL}/login?error=google`.

After saving the env vars, confirm `/api/config` returns `googleAuthEnabled: true`, the buttons appear on Login/Signup, and a Google sign-in lands on the dashboard with the session cookie on the frontend domain.

---

## 7. Go-live checklist

**Infrastructure and secrets**

- [ ] Neon database created; `npx prisma migrate deploy` reports no pending migrations; no demo seed data in production.
- [ ] Render service is healthy at `/health`; `NODE_ENV=production`; `JWT_SECRET` and `IP_HASH_SALT` are long and unique; `DATABASE_URL` uses `sslmode=require`.
- [ ] `PAYMENTS_MOCK` is not enabled (and cannot be in production); `payments=razorpay` in Render logs.
- [ ] `CLIENT_URL` is exactly the production frontend origin (https, no trailing slash); `API_BASE_URL` and `SHORT_BASE_URL` are https.
- [ ] `frontend/vercel.json` no longer contains `YOUR-RENDER-SERVICE`; `/api/health` works on the Vercel domain; deep-route refresh works.
- [ ] `frontend/.env` and `backend/.env` are not uploaded to the repo/Vercel/Render (only Render/Vercel environment panels hold production values).

**Product smoke test (production frontend)**

- [ ] Landing page loads at desktop and mobile widths; no horizontal page scroll; buttons reachable by keyboard with visible focus.
- [ ] Sign up creates an account with "Trial, 14 days left"; log out and log back in; protected routes redirect to `/login` when logged out.
- [ ] Create a short link with a custom back-half; copy it; open it in a private window and confirm a `302` to the long URL; verify the click appears on Dashboard/Analytics (allow a moment for async click recording; bots and HEAD requests are not counted).
- [ ] Pause a link → `410` page; resume → `302`; rename a back-half → old slug `404`, new slug works; delete a link with confirmation.
- [ ] Analytics: 7 vs 30 days, link filter, sources/devices/countries, recent clicks.
- [ ] QR page downloads a PNG and an SVG; both scan/encode the expected short URL.
- [ ] Settings: update name, change password, log in with the new password.
- [ ] Trial limits on a staging database: the 26th link returns `403 LINK_LIMIT_REACHED`; after expiry the dashboard shows read-only states, `POST /api/links` returns `403 TRIAL_EXPIRED`, and existing links still redirect.

**Payments**

- [ ] Live Razorpay plan (₹99/month), live keys, and live webhook secret are in use; `RAZORPAY_PLAN_ID` belongs to live mode.
- [ ] Live webhook points to `https://<api-host>/api/billing/webhook` and recent deliveries are `2xx`; no `INVALID_WEBHOOK_SIGNATURE` spam in logs.
- [ ] Real payment activates Pro; amount shows ₹99; cancel at period end works and explains the end date.
- [ ] Render logs show no repeated `[shortly] Razorpay … failed` or `Webhook processing failed` errors.

**Optional**

- [ ] Google OAuth works with the Vercel callback URL and creates/links a trial account.
- [ ] Custom frontend domain and/or `go.yourdomain.com` attached with valid TLS; `CLIENT_URL`, `SHORT_BASE_URL` and `GOOGLE_CALLBACK_URL` updated.
- [ ] Neon backups/PITR or a backup schedule chosen for your plan; monitoring alerts set on Render health check failures.

---

## 8. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| Render build: `ENOENT ... package.json` or `No package.json found` | **Root Directory** is the repo root. Set it to `backend` (Settings → Build & Deploy), or use the Blueprint. |
| Render build: `prisma: not found` / `yarn install` failure | Old build settings or an older commit. Set **Build Command** to `npm ci`, **Start Command** to `npm start`, and deploy the latest `main` (Prisma CLI is now a regular dependency). |
| Render logs: `JWT_SECRET is required when NODE_ENV=production` | `JWT_SECRET` was not saved in Render → Environment, or the service was not redeployed after adding it. Paste a generated 48-byte hex value and save. |
| Render logs: `... still contains a placeholder` | A template value such as `YOUR-RENDER-SERVICE`, `USER:PASSWORD@HOST/DBNAME`, or `PASTE_...` is still in Environment. Replace it with the real value or delete the unused variable. |
| Render logs: `JWT_SECRET looks like a placeholder or is too short` | Use a freshly generated value: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` (96 characters). |
| Render logs: `Could not connect to PostgreSQL at <host>` | Bad `DATABASE_URL`. Copy it again from Neon → Connect with **Connection pooling off**, include `?sslmode=require`, paste without quotes. `(P1000)` means wrong user/password; `(P1001)` means wrong host/port or an unreachable/paused Neon project; `(P1003)` means the database name doesn't exist. |
| Render logs: `the Shortly tables are missing or out of date` | Database is reachable but the migration did not run. Set **Start Command** to `npm start` (runs `prisma migrate deploy` before boot) or run `npx prisma migrate deploy` locally against the same `DATABASE_URL` and redeploy. |
| Render shows `Application exited early` / `No open ports detected` | Scroll up in the Logs for the `[shortly] ...` line printed just before exit; the messages above explain the cause. Do not set `PORT` manually on Render. |
| Login succeeds but `/api/auth/me` is `401` right after | Cookie not stored for the frontend origin. Use the Vercel rewrite (same-origin `/api`) with `COOKIE_SAMESITE=lax` and `COOKIE_SECURE=true`; if calling Render directly, use `COOKIE_SAMESITE=none`, `COOKIE_SECURE=true`, and add the frontend origin to `CLIENT_URL`. Check the browser kept `shortly_session` for the frontend domain. |
| `502 CHECKOUT_FAILED` on Upgrade | Razorpay rejected subscription creation: wrong `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`, missing/invalid `RAZORPAY_PLAN_ID`, plan from the other mode (test plan with live key), or an inactive Razorpay account. Check Render logs for the Razorpay description. |
| Checkout opens but payment doesn't activate Pro | `POST /api/billing/verify` failed signature check (keys mismatch or stale deploy) or webhook secret wrong. Check browser Network response and Render logs. |
| Webhook returns `503 WEBHOOK_NOT_CONFIGURED` | `RAZORPAY_WEBHOOK_SECRET` is missing on Render, or the service was not redeployed after adding it. |
| Webhook returns `400 INVALID_WEBHOOK_SIGNATURE` | Webhook secret in Razorpay and Render differ, or the request was modified by an intermediary. Point the webhook directly at Render, not at a preview URL. |
| Short link 404s on the frontend domain | Short links must use `SHORT_BASE_URL` (Render/API host or `go.yourdomain.com`), not the Vercel SPA host. See step 5. |
| CORS error in browser console | Frontend origin doesn't match `CLIENT_URL` on Render. Use the exact scheme + host; set `CLIENT_URL` and let the service restart. |
| Render service cold/slow on first request | Free/auto-sleep tiers spin down. Upgrade instance or expect a cold start. Neon's free tier can also suspend; first query may be slower. |
| `429 RATE_LIMITED` | In-memory limits (900 requests / 15 min per IP for `/api`, 40 failed auth attempts / 15 min, 120 link creations / 15 min). Wait or use the separate limits; behind proxies, Render sets the client IP headers and `trust proxy` is already configured. |
| Google login returns to `/login?error=google` | Missing/mismatched redirect URI, wrong client secret, or callback URL not matching `GOOGLE_CALLBACK_URL`; also check `CLIENT_URL` for the failure redirect. |
| `email and password don't match` / cannot log in after seed | Demo/seed users only exist where you ran the seed. In production everyone signs up; don't run the seed on the production database. |

Rollbacks: use Render → Deploys → Rollback for the API and Vercel → Deployments → Promote/Rollback for the frontend. Prisma migrations are forward-only; if you need to revert a schema change, write a new corrective migration and test it on a Neon branch first.
