import { prisma } from './prisma.js';
import { TRIAL_LINK_LIMIT } from '../config/constants.js';
import { buildShortUrl } from './urls.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function iso(date) {
  return date instanceof Date ? date.toISOString() : null;
}

function daysUntil(target, now) {
  return Math.ceil((target.getTime() - now.getTime()) / DAY_MS);
}

/**
 * Single source of truth for what a user may do right now.
 * - Pro (plan PRO and accessUntil in the future) has full access.
 * - Otherwise an unexpired trial allows up to TRIAL_LINK_LIMIT links.
 * - Expired workspaces stay readable; only creating links is blocked.
 */
export function computeEntitlements(user, linksUsed = 0, now = new Date()) {
  const trialEndsAt = new Date(user.trialEndsAt);
  const trialDaysTotal = Number.isFinite(user.trialDaysTotal) ? user.trialDaysTotal : 14;
  const proAccessUntil = user.plan === 'PRO' && user.accessUntil ? new Date(user.accessUntil) : null;
  const proActive = Boolean(proAccessUntil && proAccessUntil.getTime() > now.getTime());
  // A trial only decides access while the account is not on Pro. Once someone
  // upgrades, an ended Pro plan makes the workspace read-only instead of
  // dropping them back into whatever was left of the trial window.
  const trialActive = user.plan !== 'PRO' && trialEndsAt.getTime() > now.getTime();

  let status = 'EXPIRED';
  if (proActive) status = 'ACTIVE';
  else if (trialActive) status = 'TRIAL';

  const rawTrialDays = trialActive ? Math.max(0, daysUntil(trialEndsAt, now)) : 0;
  const trialDaysLeft = Math.min(trialDaysTotal, rawTrialDays);
  const rawProDays = proActive && proAccessUntil ? Math.max(0, daysUntil(proAccessUntil, now)) : 0;
  const daysLeft = status === 'ACTIVE' ? rawProDays : status === 'TRIAL' ? trialDaysLeft : 0;

  const linkLimit = status === 'TRIAL' ? TRIAL_LINK_LIMIT : null;
  let blockReason = null;
  if (status === 'TRIAL' && linksUsed >= TRIAL_LINK_LIMIT) blockReason = 'LINK_LIMIT_REACHED';
  if (status === 'EXPIRED') blockReason = 'TRIAL_EXPIRED';

  const hasAccess = status === 'ACTIVE' || status === 'TRIAL';
  const canCreateLink = status === 'ACTIVE' || (status === 'TRIAL' && linksUsed < TRIAL_LINK_LIMIT);

  return {
    status,
    plan: user.plan,
    trialActive,
    proActive,
    hasAccess,
    canCreateLink,
    blockReason,
    trialEndsAt: iso(trialEndsAt),
    accessUntil: user.plan === 'PRO' ? iso(proAccessUntil) : null,
    daysLeft,
    trialDaysTotal,
    linksUsed,
    linkLimit,
  };
}

export async function loadEntitlements(user, db = prisma, now = new Date()) {
  const linksUsed = await db.link.count({ where: { userId: user.id } });
  return { linksUsed, entitlements: computeEntitlements(user, linksUsed, now) };
}

export function serializeUser(user, entitlements) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl ?? null,
    hasPassword: Boolean(user.passwordHash),
    googleConnected: Boolean(user.googleId),
    plan: user.plan,
    trialEndsAt: iso(user.trialEndsAt),
    accessUntil: user.plan === 'PRO' ? iso(user.accessUntil) : null,
    createdAt: iso(user.createdAt),
    entitlements,
  };
}

export async function buildUserPayload(user, db = prisma, now = new Date()) {
  const { entitlements } = await loadEntitlements(user, db, now);
  return serializeUser(user, entitlements);
}

export function serializeLink(link) {
  return {
    id: link.id,
    slug: link.slug,
    shortUrl: buildShortUrl(link.slug),
    longUrl: link.longUrl,
    title: link.title ?? null,
    isActive: link.isActive,
    clicks: link.clicks,
    lastClickedAt: iso(link.lastClickedAt),
    createdAt: iso(link.createdAt),
    updatedAt: iso(link.updatedAt),
  };
}

export function serializeSubscription(subscription) {
  return {
    id: subscription.id,
    status: subscription.status,
    amount: subscription.amount,
    currency: subscription.currency,
    razorpayPaymentId: subscription.razorpayPaymentId ?? null,
    razorpaySubscriptionId: subscription.razorpaySubscriptionId ?? null,
    currentStart: iso(subscription.currentStart),
    currentEnd: iso(subscription.currentEnd),
    createdAt: iso(subscription.createdAt),
  };
}
