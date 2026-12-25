import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(here, '..', '..');

dotenv.config({ path: path.join(backendRoot, '.env'), quiet: true });

function bool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

function int(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function trimSlash(value) {
  return value.replace(/\/+$/, '');
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const port = int(process.env.PORT, 4000);
const apiBaseUrl = trimSlash(process.env.API_BASE_URL || `http://localhost:${port}`);
const clientUrl = trimSlash(process.env.CLIENT_URL || 'http://localhost:5173');
const shortBaseUrl = trimSlash(process.env.SHORT_BASE_URL || apiBaseUrl);

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return url.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  }
}

// Catches values copied from a template and never replaced, e.g.
// "https://YOUR-RENDER-SERVICE.onrender.com" or "postgresql://USER:PASSWORD@HOST/DBNAME".
function looksLikePlaceholder(value) {
  const text = String(value || '').trim();
  return (
    /YOUR[-_]/i.test(text) ||
    /PASTE_/i.test(text) ||
    /replace-with/i.test(text) ||
    /USER:PASSWORD@HOST/i.test(text) ||
    /@HOST\//i.test(text) ||
    /\bDBNAME\b/i.test(text) ||
    /\bchangeme\b/i.test(text) ||
    /<[^>]+>/.test(text)
  );
}

function failEnv(message) {
  throw new Error(`[shortly] ${message}`);
}

if (isProd) {
  const urlVars = {
    API_BASE_URL: process.env.API_BASE_URL,
    SHORT_BASE_URL: process.env.SHORT_BASE_URL,
    CLIENT_URL: process.env.CLIENT_URL,
    GOOGLE_CALLBACK_URL: process.env.GOOGLE_CALLBACK_URL,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_PLAN_ID: process.env.RAZORPAY_PLAN_ID,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
  };
  for (const [key, value] of Object.entries(urlVars)) {
    if (value && looksLikePlaceholder(value)) {
      failEnv(`${key} still contains a placeholder. Set it to the real value in Render → Environment, or remove it if unused.`);
    }
  }
  if (process.env.DATABASE_URL && looksLikePlaceholder(process.env.DATABASE_URL)) {
    failEnv('DATABASE_URL still contains a placeholder. Paste the real Neon/PostgreSQL connection string into Render → Environment.');
  }
  if (process.env.DATABASE_URL && !/^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL.trim())) {
    failEnv('DATABASE_URL must start with postgresql:// (copy it from Neon → Connect).');
  }
  if (!process.env.API_BASE_URL) {
    console.warn('[shortly] API_BASE_URL is not set; defaulting to localhost. Set it to your Render service URL (https://<service>.onrender.com) so short links and QR codes use the public host.');
  }
  if (!process.env.SHORT_BASE_URL) {
    console.warn('[shortly] SHORT_BASE_URL is not set; it falls back to API_BASE_URL. Set both to your Render service URL (or custom short domain).');
  }
  if (!process.env.CLIENT_URL) {
    console.warn('[shortly] CLIENT_URL is not set; defaulting to localhost. Set it to your Vercel frontend URL (https://<project>.vercel.app).');
  }
}

const clientOrigins = new Set(
  clientUrl
    .split(',')
    .map((item) => trimSlash(item.trim()))
    .filter(Boolean),
);
if (!isProd) {
  clientOrigins.add('http://localhost:5173');
  clientOrigins.add('http://127.0.0.1:5173');
  clientOrigins.add('http://localhost:4173');
}

const jwtSecret = process.env.JWT_SECRET || (isProd ? '' : 'shortly-local-development-secret-change-me');
if (!jwtSecret) {
  failEnv('JWT_SECRET is required when NODE_ENV=production. Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
}
if (isProd) {
  if (looksLikePlaceholder(jwtSecret) || jwtSecret.length < 32) {
    failEnv('JWT_SECRET looks like a placeholder or is too short. Paste a 48-byte random hex value (at least 32 characters) into Render → Environment.');
  }
  if (process.env.IP_HASH_SALT && looksLikePlaceholder(process.env.IP_HASH_SALT)) {
    failEnv('IP_HASH_SALT still contains a placeholder. Paste a second random hex value into Render → Environment.');
  }
}

const paymentsMockRequested = bool(process.env.PAYMENTS_MOCK, false);
const paymentsMock = paymentsMockRequested && !isProd;
if (paymentsMockRequested && isProd) {
  console.warn('[shortly] PAYMENTS_MOCK is ignored when NODE_ENV=production.');
}

const razorpay = {
  keyId: process.env.RAZORPAY_KEY_ID?.trim() || '',
  keySecret: process.env.RAZORPAY_KEY_SECRET?.trim() || '',
  planId: process.env.RAZORPAY_PLAN_ID?.trim() || '',
  webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '',
};
razorpay.configured = Boolean(razorpay.keyId && razorpay.keySecret && razorpay.planId);

const google = {
  clientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
  clientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
  callbackUrl: process.env.GOOGLE_CALLBACK_URL?.trim() || `${apiBaseUrl}/api/auth/google/callback`,
};
google.enabled = Boolean(google.clientId && google.clientSecret);

const requestedSameSite = (process.env.COOKIE_SAMESITE || 'lax').trim().toLowerCase();
const cookieSameSite = ['lax', 'strict', 'none'].includes(requestedSameSite) ? requestedSameSite : 'lax';
const cookieSecure = bool(process.env.COOKIE_SECURE, isProd) || cookieSameSite === 'none';

export const env = {
  nodeEnv,
  isProd,
  port,
  backendRoot,
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret,
  clientUrl,
  clientOrigins: [...clientOrigins],
  apiBaseUrl,
  shortBaseUrl,
  shortHost: hostOf(shortBaseUrl),
  google,
  googleAuthEnabled: google.enabled,
  razorpay,
  razorpayConfigured: razorpay.configured,
  paymentsMock,
  ipHashSalt: process.env.IP_HASH_SALT?.trim() || jwtSecret,
  redisUrl: process.env.REDIS_URL?.trim() || '',
  cookieSameSite,
  cookieSecure,
  trialDays: int(process.env.TRIAL_DAYS, 14),
  trialLinkLimit: int(process.env.TRIAL_LINK_LIMIT, 25),
  logRequests: process.env.LOG_REQUESTS === undefined ? !isProd : bool(process.env.LOG_REQUESTS, false),
};
