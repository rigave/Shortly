# Shortly

Shortly is a Bitly-style link shortener SaaS built as a PERN application: **PostgreSQL + Express + React + Node**. It covers the whole flow from sign-up to payment: paste a long URL, get a clean short link with a QR code and click analytics, use everything free for 14 days (up to 25 links, no card), then continue on **Shortly Pro at ₹99/month** through Razorpay.

The UI is a custom "playful utility" design (Sunbeam, Porcelain, Charcoal, Wisteria and Iris) with an accessible component layer; the API is a JSON service with cookie sessions, Prisma migrations and Razorpay subscriptions.

## What's included

- **Accounts** – email + password sign-up and login, optional Google OAuth, HttpOnly session cookie, profile name update, password change. Sign-up starts a 14-day trial automatically.
- **Short links** – create from a long `http`/`https` URL with an auto-generated 6-character back-half or a custom one (3–32 lowercase letters, digits and single hyphens). Pause/resume, rename, delete, search, filter and paginate.
- **Redirects** – `GET /:slug` on the API host issues a `302` to the destination, pauses return `410`, unknown or malformed slugs return a friendly `404`. Reserved slugs (`api`, `dashboard`, `login`, …) cannot be claimed.
- **QR codes** – every link gets a QR code automatically. Download as PNG (880 px, ready for screens) or SVG (ready for print), or copy the short link.
- **Analytics** – dashboard summary (clicks, active links, 7-day bar chart) and an analytics page with clicks by day (7 or 30 days), top sources, devices, countries and recent clicks; filter the whole view by link.
- **Trials and plans** – during the trial every feature is open and creating links is capped at 25. When the trial ends the workspace becomes read-only: existing links keep redirecting and reports stay available, but `POST /api/links` is blocked and the UI guides the user to Pro. Pro is ₹99/month and removes the link limit.
- **Payments** – Razorpay Subscriptions checkout, signature-verified payment confirmation, cancel-at-period-end, and a raw-body-verified webhook with event-id idempotency. A local-only mock mode confirms a test payment from the Billing page without Razorpay keys.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, React Router, `lucide-react`, `qrcode` |
| Backend | Node.js ≥ 20, Express 4 (ESM), Prisma ORM **6.19.3**, Zod, `jsonwebtoken`, `bcryptjs`, `passport-google-oauth20` (optional), `razorpay`, `helmet`, `express-rate-limit` |
| Database | PostgreSQL (tested against PostgreSQL 18; Neon is the deployment target) |
| Payments | Razorpay Subscriptions (INR, monthly) |

## Project layout

```
.
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma            # User, Link, Click, Subscription, WebhookEvent
│   │   ├── migrations/              # 20261223000000_init
│   │   └── seed.js                  # dev-only demo workspace
│   └── src/
│       ├── app.js                   # Express wiring, webhook before JSON, /:slug route
│       ├── server.js                # startup, graceful shutdown
│       ├── config/                  # env, passport, constants (price, trial, limits)
│       ├── controllers/             # auth, links, redirect, dashboard, analytics, billing, user
│       ├── lib/                     # entitlements, slugs, URLs, click tracking, validation
│       ├── middleware/              # auth, error handling, rate limits
│       └── routes/                  # /api/auth, /api/links, /api/dashboard, /api/analytics, /api/billing, /api/user, /api/config
├── frontend/
│   ├── src/
│   │   ├── pages/                   # Landing, Login, Signup, Home, Links, Analytics, QR, Billing, Settings
│   │   ├── components/              # AppShell, LinkCreator, LinkResult, LinksTable, Modal, Notices, …
│   │   ├── context/AuthContext.tsx
│   │   ├── lib/                     # api client, format helpers
│   │   └── styles/                  # tokens, base, landing, auth, app
│   ├── vercel.json                  # /api rewrite (replace Render URL) + SPA fallback
│   └── vite.config.ts               # dev proxy /api → http://localhost:4000
├── README.md
└── DEPLOYMENT.md                    # Neon + Render + Vercel + Razorpay runbook
```

## Run locally

### Prerequisites

- Node.js 20 or newer (tested on Node 24) and npm
- A PostgreSQL database (local PostgreSQL 14+ or a free Neon project)
- Optional for real payments: a Razorpay account in test mode. No keys needed if `PAYMENTS_MOCK=true`.

### 1. Database

Create an empty PostgreSQL database named `shortly`, or use a Neon connection string. Prisma migrations create every table.

### 2. Backend

```bash
cd backend
cp .env.example .env          # Windows: Copy-Item .env.example .env
# Edit .env: set DATABASE_URL (and keep PAYMENTS_MOCK=true for local payments)
npm install
npx prisma migrate deploy
npm run seed
npm run dev
```

The API starts on `http://localhost:4000`. `npm run dev` uses `node --watch`; `npm start` applies pending Prisma migrations (`prisma migrate deploy`) and then starts the API without watching. Health checks: `GET /health` and `GET /api/health`.

`npm run seed` creates or resets **one** demo workspace and leaves other accounts alone. It wipes the demo account's links and subscriptions and recreates 6 sample links (5 active, 1 paused) pointing at `example.com`, with 101 synthetic clicks spread over 14 days.

> Demo account: `demo@shortly.app` / `demo1234` (trial with 9 days left).
> The seed refuses to run when `NODE_ENV=production` unless `ALLOW_PROD_SEED=true`. Never run it against real user data: the demo password is fixed.

### 3. Frontend

In a second terminal:

```bash
cd frontend
cp .env.example .env          # optional; the default is an empty VITE_API_BASE_URL
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` to `http://localhost:4000`, so the session cookie works as a same-origin cookie. The frontend production build is `npm run build` (output in `frontend/dist`), previewed with `npm run preview` on port 4173.

### Environment variables

Copy `backend/.env.example` to `backend/.env`. Variables are read from `backend/.env` regardless of the directory you start the server from.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string. Neon example: `postgresql://user:pass@ep-xxx.region.aws.neon.tech/shortly?sslmode=require` |
| `JWT_SECRET` | yes in production | Signs the session cookie. Generate with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. A dev fallback exists only when `NODE_ENV` is not `production`. |
| `NODE_ENV` | no | `development` (default) or `production`. Production enforces `JWT_SECRET`, ignores `PAYMENTS_MOCK`, enables secure cookies by default. |
| `PORT` | no | API port, default `4000` (Render sets `PORT` automatically). |
| `API_BASE_URL` | no | Public URL of the API, default `http://localhost:${PORT}`. Used for the default Google callback URL and as the fallback `SHORT_BASE_URL`. |
| `CLIENT_URL` | yes in production | Public URL of the frontend. Used for CORS and post-OAuth redirects. Use a single origin in production (the CORS check also accepts a comma-separated list). |
| `SHORT_BASE_URL` | recommended | Base URL printed on short links and encoded in QR codes, e.g. `https://go.yourdomain.com` or `https://shortly-api.onrender.com`. Defaults to `API_BASE_URL`. This host must serve `GET /:slug`. |
| `COOKIE_SAMESITE` | no | `lax` (default), `strict` or `none`. Keep `lax` when the frontend calls `/api` on its own origin (Vite proxy or Vercel rewrite). |
| `COOKIE_SECURE` | no | Defaults to `true` when `NODE_ENV=production`; forced `true` when `COOKIE_SAMESITE=none`. Set `false` only for plain-HTTP development. |
| `TRIAL_DAYS` | no | Trial length in days, default `14`. |
| `TRIAL_LINK_LIMIT` | no | Links allowed during the trial, default `25`. |
| `IP_HASH_SALT` | recommended | Salt for hashing visitor IPs stored with click events. Falls back to `JWT_SECRET` if unset. |
| `RAZORPAY_KEY_ID` | for real payments | Razorpay API key id. |
| `RAZORPAY_KEY_SECRET` | for real payments | Razorpay API key secret. Also verifies checkout payment signatures. |
| `RAZORPAY_PLAN_ID` | for real payments | Subscription plan id for the ₹99/month plan (amount 9900 paise, INR, monthly). |
| `RAZORPAY_WEBHOOK_SECRET` | for real payments | Secret configured on the Razorpay webhook. Without it `POST /api/billing/webhook` answers `503 WEBHOOK_NOT_CONFIGURED`. |
| `PAYMENTS_MOCK` | no | `true` enables local test payments with no Razorpay keys. Always ignored when `NODE_ENV=production`. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | optional | Enable the Google button on Login/Signup when both are set. |
| `GOOGLE_CALLBACK_URL` | optional | OAuth redirect URI. Defaults to `${API_BASE_URL}/api/auth/google/callback`. See `DEPLOYMENT.md` for the Vercel rewrite setup. |
| `REDIS_URL` | optional | Reserved for shared caching. The current build stores rate-limit counters in memory and does not require Redis. |
| `LOG_REQUESTS` | no | `true` logs HTTP requests (off by default in production, on in development). |

| Frontend variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | empty → `/api` | Leave empty for the dev proxy and the Vercel `/api` rewrite. Only set it to an absolute API URL if the browser talks to the API directly; in that case cross-site cookies require `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true`. |

## Plans, trials and entitlements

The rules live in `backend/src/lib/entitlements.js` and are the single source of truth for both API responses and UI state.

| State | How it is determined | What the user can do |
| --- | --- | --- |
| `ACTIVE` (Pro) | `plan === 'PRO'` and `accessUntil > now` | Unlimited links, all features. |
| `TRIAL` | not active Pro and `trialEndsAt > now` | Create links while `linksUsed < trialLinkLimit` (25). At the limit: `canCreateLink=false`, `blockReason=LINK_LIMIT_REACHED` and `POST /api/links` returns `403 LINK_LIMIT_REACHED`. |
| `EXPIRED` | otherwise | Read-only workspace: `POST /api/links` returns `403 TRIAL_EXPIRED`, existing links keep redirecting, and viewing links, editing/pausing/deleting, QR codes, analytics and settings keep working. |

- Sign-up starts a fresh trial (`trialEndsAt = now + TRIAL_DAYS`, `trialDaysTotal = TRIAL_DAYS`).
- Pro access is stored as `plan='PRO'` plus `accessUntil`. When Pro lapses the stored plan stays `PRO` and the status becomes `EXPIRED` (shown as "Pro expired"); an expired Pro account never falls back into a still-open trial.
- Pro is **₹99 per month** (9900 paise, INR). Payments are handled entirely by Razorpay; Shortly never receives card details.
- Mock mode (`PAYMENTS_MOCK=true`, non-production): `POST /api/billing/checkout` returns `{mode:"mock"}`, and `POST /api/billing/verify {mock:true}` creates a mock subscription and grants 30 days of Pro. Mock subscriptions (`mock_sub_*`/`mock_pay_*`) are cancelled in the database without calling Razorpay.
- Real mode: `POST /api/billing/checkout` creates a Razorpay subscription for `RAZORPAY_PLAN_ID` (`total_count: 120`, notes `userId`/`email`) and returns the key id and `subscriptionId` for Razorpay Checkout. `POST /api/billing/verify` checks the HMAC signature `payment_id|subscription_id` against `RAZORPAY_KEY_SECRET` and activates Pro for 30 days.
- Cancel: `POST /api/billing/cancel` asks Razorpay to cancel at the end of the current cycle (or marks a mock subscription) and sets the local status to `CANCELLING`; access remains until `accessUntil`.
- Webhooks at `POST /api/billing/webhook`: raw body is mounted before `express.json()`, signature is verified against `x-razorpay-signature` with `RAZORPAY_WEBHOOK_SECRET`, event ids (`x-razorpay-event-id` or body `id`) are deduplicated in `WebhookEvent`, and processing runs in a Prisma transaction. Handled events: `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.resumed` (activate/extend access), `subscription.cancelled`, `subscription.completed`, `subscription.expired`, `subscription.halted`, `subscription.paused`. Active events extend `accessUntil = max(existing, new period end)`.

## API overview

All JSON endpoints live under `/api`. Errors use the shape `{"error":{"code":"…","message":"…","details?"}}`. Authentication uses the HttpOnly cookie `shortly_session` (JWT and cookie both valid for 30 days, `SameSite` from env).

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `GET /health`, `GET /api/health` | no | Liveness + database ping. |
| `GET /api/config` | no | Public config: short base URL/host, trial length/limit, price, whether Google and/or Razorpay are enabled, mock payments. |
| `POST /api/auth/signup` | no | `{name, email, password}`. Password: 8–72 chars, at least one letter and one number. Starts trial. |
| `POST /api/auth/login` | no | `{email, password}`. Sets session cookie. |
| `POST /api/auth/logout` | no | Clears session cookie. |
| `GET /api/auth/me` | cookie | Current user + entitlements, or `200 {"user":null}` when no valid session is present. |
| `GET /api/auth/google`, `GET /api/auth/google/callback` | no | Optional Google OAuth (`GOOGLE_AUTH_DISABLED` / redirect with `error=google` when not configured). |
| `GET /api/links` | cookie | Query: `q`, `status=all\|active\|paused`, `page`, `limit` (1–100, default 8). Returns own links + pagination. |
| `POST /api/links` | cookie | `{longUrl, slug?}`. `longUrl` up to 2048 chars, http/https without embedded credentials. Custom slug is lowercased and validated. Blocked when trial expired or limit reached. |
| `PATCH /api/links/:id` | cookie | `{slug?, isActive?}` — rename back-half and/or pause/resume. |
| `DELETE /api/links/:id` | cookie | Deletes own link (and its click events). Returns `204`. |
| `GET /api/dashboard/summary` | cookie | Totals, links count, last-7-day click series, recent links, weekly clicks, entitlements. |
| `GET /api/analytics` | cookie | Query: `days=7\|30`, optional `linkId`. Returns clicks by day, all-time clicks, top sources, devices, countries, recent clicks, top links. |
| `GET /api/billing` | cookie | Entitlements, price, payment configuration flags and the user's subscriptions. |
| `POST /api/billing/checkout` | cookie | Starts a Razorpay subscription (or returns mock mode). |
| `POST /api/billing/verify` | cookie | Verifies Razorpay payment signature and activates Pro; `{mock:true}` in mock mode. |
| `POST /api/billing/cancel` | cookie | Cancels the active subscription at period end. |
| `POST /api/billing/webhook` | signature | Razorpay webhook receiver (no session cookie; raw body). |
| `GET /api/user/profile`, `PATCH /api/user/profile` | cookie | Read profile; update `{name}` (2–60 chars). |
| `PATCH /api/user/password` | cookie | `{currentPassword?, newPassword}`. Accounts with a password must supply the current one; new password 8–72 chars with a letter and a number. |
| `GET /:slug` | no | Short-link redirect (`302`, `Cache-Control: no-store`). Paused → `410` HTML; unknown or invalid slug → `404` HTML. Clicks are recorded asynchronously, ignoring obvious bots and non-HTML/HEAD requests; a salted hash of the visitor IP is stored (never the raw IP). |

Rate limits are in-memory per process and keyed by client IP: 900 requests / 15 min for `/api`, 40 failed sign-in/sign-up attempts / 15 min for auth endpoints, 120 link creations / 15 min for `POST /api/links`. Exceeding a limit returns `429 RATE_LIMITED`.

Common error codes: `VALIDATION_ERROR`, `EMAIL_TAKEN`, `INVALID_CREDENTIALS`, `UNAUTHENTICATED`, `SLUG_TAKEN`, `LINK_NOT_FOUND`, `TRIAL_EXPIRED`, `LINK_LIMIT_REACHED`, `INVALID_CURRENT_PASSWORD`, `RATE_LIMITED`, `GOOGLE_AUTH_DISABLED`, `PAYMENTS_NOT_CONFIGURED`, `MOCK_PAYMENTS_DISABLED`, `CHECKOUT_FAILED`, `INVALID_PAYMENT_SIGNATURE`, `NOT_ACTIVE`, `ALREADY_CANCELLING`, `CANCEL_UNAVAILABLE`, `CANCEL_FAILED`, `WEBHOOK_NOT_CONFIGURED`, `INVALID_WEBHOOK_SIGNATURE`, `WEBHOOK_FAILED`, `NOT_FOUND`, `INVALID_JSON`, `INTERNAL_ERROR`.

## Scripts

Backend (`backend/`):

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the API with `node --watch` on `PORT` (4000). |
| `npm start` | Apply pending Prisma migrations, then start the API without watching (used on Render). |
| `npm run prisma:generate` | Regenerate the Prisma client (also runs on `postinstall`). |
| `npm run prisma:migrate` | `prisma migrate dev` for creating new migrations locally. |
| `npm run prisma:deploy` | `prisma migrate deploy` for applying committed migrations (local or production). |
| `npm run prisma:studio` | Open Prisma Studio. |
| `npm run seed` | Reset the dev demo workspace (`demo@shortly.app`). Refuses production unless `ALLOW_PROD_SEED=true`. |

Frontend (`frontend/`):

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on `http://localhost:5173` with `/api` proxied to port 4000. |
| `npm run build` | Type-check (`tsc -b`) and build to `dist/`. |
| `npm run preview` | Preview the production build on port 4173. |
| `npm run lint` | Type-check only (`tsc --noEmit`). |

## Verification

What has actually been exercised on this codebase:

- **API flows (14 checks, PostgreSQL)**: health/CORS, validation errors, signup/trial creation, cookie session/logout/login and password rules, link create/validation/reserved slugs/conflicts, list/search/filter/pagination, update/pause/delete, redirects and click tracking (bot filter, HEAD, HTML fallbacks), dashboard/analytics, cross-workspace isolation, mock upgrade/cancel/Pro expiry, 25-link trial limit, expired-trial read-only behaviour while existing links still redirect, profile/password updates, unconfigured webhook, and the auth rate limiter returning `429 RATE_LIMITED`.
- **Razorpay/webhook logic (8 checks on a second instance)**: configured payment flags, invalid/missing/malformed webhook signatures, `subscription.activated` with event-id idempotency, `subscription.charged` extension and payment id, cancelled/halted/paused/completed/expired status handling that preserves paid access, `subscription.authenticated` creating a subscription from notes, unknown subscription/event safety, and verify HMAC valid/invalid/mismatch with mock payments disabled. The real Razorpay API call with dummy keys returned an auth error and the API surfaced a clean `502 CHECKOUT_FAILED` — no live Razorpay payment was completed.
- **Frontend**: `npm run build` succeeds (TypeScript + Vite); Hallmark `sloplint` reports clean (`0 FAIL, 0 REFLEX, 0 WARN` with `--genre playful --scope app --tier floor`); module/landing/auth/app views were checked in headless Chrome at 1440 px and 390 px, including logged-out Login/Signup, landing quick-shorten → Signup → auto-created link, Links edit/pause/resume modal and focus handling, Analytics loaded state and filters, QR preview, Billing trial/Pro/cancel modal, Settings, and the expired-trial read-only screens.

Not verified here (external services): a live Razorpay charge/subscription/webhook delivery with real keys, live Google OAuth, real email delivery, and physical mobile devices. `DEPLOYMENT.md` includes a test-mode checklist for exactly these steps.

## Known limitations

- No email verification, password-reset email, or change-email flow yet. Email is read-only in Settings; signed-in users with a password can change it.
- Rate limits and optional `REDIS_URL` are not shared across multiple backend instances; run one API instance or add a shared store before scaling horizontally.
- Changing `SHORT_BASE_URL` changes the links shown and copied from the app; previously shared links keep working as long as their old host still reaches this API.
- Trial and Pro period checks use server time (UTC instants); click buckets are grouped by UTC day.

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the step-by-step Neon + Render + Vercel + Razorpay runbook, environment setup, custom short-domain notes, Google OAuth setup, and the go-live checklist.
