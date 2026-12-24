import { createHmac, timingSafeEqual } from 'node:crypto';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import RazorpayPkg from 'razorpay';
import { env } from '../config/env.js';
import { PRICE, PRO_BILLING_CYCLES, PRO_PERIOD_DAYS, addDays } from '../config/constants.js';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../lib/http.js';
import { parseOrThrow } from '../lib/validation.js';
import {
  buildUserPayload,
  loadEntitlements,
  serializeSubscription,
} from '../lib/entitlements.js';

const RazorpayCtor = RazorpayPkg?.default ?? RazorpayPkg?.Razorpay ?? RazorpayPkg;

let razorpayClient = null;
function getRazorpay() {
  if (!env.razorpayConfigured) return null;
  if (!razorpayClient) {
    razorpayClient = new RazorpayCtor({
      key_id: env.razorpay.keyId,
      key_secret: env.razorpay.keySecret,
    });
  }
  return razorpayClient;
}

function safeEqualHex(expectedHex, providedHex) {
  if (typeof expectedHex !== 'string' || typeof providedHex !== 'string') return false;
  const expected = Buffer.from(expectedHex, 'utf8');
  const provided = Buffer.from(providedHex, 'utf8');
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

function unixToDate(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return new Date(seconds * 1000);
}

function laterDate(a, b) {
  if (!a) return b;
  if (!b) return a;
  return a.getTime() >= b.getTime() ? a : b;
}

/** Extends Pro access without ever shortening time the user already paid for. */
function nextAccessUntil(user, periodEnd) {
  const now = new Date();
  const current = user.accessUntil && user.accessUntil.getTime() > now.getTime() ? user.accessUntil : null;
  return laterDate(current, periodEnd);
}

export async function getBilling(req, res) {
  const [{ entitlements }, subscriptions] = await Promise.all([
    loadEntitlements(req.user),
    prisma.subscription.findMany({
      where: { userId: req.user.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 24,
    }),
  ]);

  res.json({
    entitlements,
    price: PRICE,
    paymentsMock: env.paymentsMock,
    razorpayConfigured: env.razorpayConfigured,
    subscriptions: subscriptions.map(serializeSubscription),
  });
}

export async function createCheckout(req, res) {
  if (env.paymentsMock) {
    res.json({
      mode: 'mock',
      amount: PRICE.amount,
      currency: PRICE.currency,
    });
    return;
  }

  const razorpay = getRazorpay();
  if (!razorpay) {
    throw new HttpError(
      503,
      'PAYMENTS_NOT_CONFIGURED',
      'Card payments are not connected yet. Add Razorpay keys on the server to accept upgrades.',
    );
  }

  let gatewaySubscription;
  try {
    gatewaySubscription = await razorpay.subscriptions.create({
      plan_id: env.razorpay.planId,
      customer_notify: 1,
      quantity: 1,
      total_count: PRO_BILLING_CYCLES,
      notes: {
        userId: req.user.id,
        email: req.user.email,
      },
    });
  } catch (error) {
    const description = error?.error?.description || error?.message || 'Razorpay rejected the request.';
    console.error('[shortly] Razorpay subscription create failed:', description);
    throw new HttpError(
      502,
      'CHECKOUT_FAILED',
      'Checkout could not start with Razorpay right now. Try again in a moment.',
    );
  }

  if (!gatewaySubscription?.id) {
    throw new HttpError(502, 'CHECKOUT_FAILED', 'Checkout could not start with Razorpay right now. Try again in a moment.');
  }

  await prisma.subscription.create({
    data: {
      userId: req.user.id,
      status: 'CREATED',
      amount: PRICE.amount,
      currency: PRICE.currency,
      razorpaySubscriptionId: gatewaySubscription.id,
    },
  });

  res.json({
    mode: 'razorpay',
    keyId: env.razorpay.keyId,
    subscriptionId: gatewaySubscription.id,
    name: 'Shortly Pro',
    description: 'Shortly Pro monthly plan',
    prefill: { name: req.user.name, email: req.user.email },
    amount: PRICE.amount,
    currency: PRICE.currency,
  });
}

const verifySchema = z.object({
  mock: z.boolean().optional(),
  razorpay_payment_id: z.string().trim().max(120).optional(),
  razorpay_subscription_id: z.string().trim().max(120).optional(),
  razorpay_signature: z.string().trim().max(256).optional(),
});

async function grantMockPro(user) {
  const now = new Date();
  const periodEnd = addDays(now, PRO_PERIOD_DAYS);
  const stamp = nanoid(10);

  const updated = await prisma.$transaction(async (tx) => {
    const accessUntil = nextAccessUntil(user, periodEnd);
    await tx.subscription.create({
      data: {
        userId: user.id,
        status: 'ACTIVE',
        amount: PRICE.amount,
        currency: PRICE.currency,
        razorpaySubscriptionId: `mock_sub_${stamp}`,
        razorpayPaymentId: `mock_pay_${stamp}`,
        currentStart: now,
        currentEnd: accessUntil,
      },
    });
    return tx.user.update({
      where: { id: user.id },
      data: { plan: 'PRO', accessUntil },
    });
  });

  return updated;
}

async function activateRealSubscription(user, subscriptionId, paymentId) {
  const now = new Date();
  const periodEnd = addDays(now, PRO_PERIOD_DAYS);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.subscription.findUnique({ where: { razorpaySubscriptionId: subscriptionId } });
    const accessUntil = nextAccessUntil(user, periodEnd);

    if (existing) {
      await tx.subscription.update({
        where: { id: existing.id },
        data: {
          status: 'ACTIVE',
          razorpayPaymentId: paymentId,
          currentStart: existing.currentStart || now,
          currentEnd: laterDate(existing.currentEnd, accessUntil),
        },
      });
    } else {
      await tx.subscription.create({
        data: {
          userId: user.id,
          status: 'ACTIVE',
          amount: PRICE.amount,
          currency: PRICE.currency,
          razorpaySubscriptionId: subscriptionId,
          razorpayPaymentId: paymentId,
          currentStart: now,
          currentEnd: accessUntil,
        },
      });
    }

    return tx.user.update({
      where: { id: user.id },
      data: { plan: 'PRO', accessUntil },
    });
  });
}

export async function verifyPayment(req, res) {
  const data = parseOrThrow(verifySchema, req.body ?? {});

  if (data.mock) {
    if (!env.paymentsMock) {
      throw new HttpError(403, 'MOCK_PAYMENTS_DISABLED', 'Test payments are turned off on this server.');
    }
    const updated = await grantMockPro(req.user);
    res.json({ user: await buildUserPayload(updated) });
    return;
  }

  const details = {};
  if (!data.razorpay_payment_id) details.razorpay_payment_id = 'The payment reference is missing.';
  if (!data.razorpay_subscription_id) details.razorpay_subscription_id = 'The subscription reference is missing.';
  if (!data.razorpay_signature) details.razorpay_signature = 'The payment signature is missing.';
  if (Object.keys(details).length > 0) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      'The payment details are incomplete. If money left your account, contact support before paying again.',
      details,
    );
  }

  if (!env.razorpayConfigured) {
    throw new HttpError(503, 'PAYMENTS_NOT_CONFIGURED', 'Card payments are not connected on this server.');
  }

  const expected = createHmac('sha256', env.razorpay.keySecret)
    .update(`${data.razorpay_payment_id}|${data.razorpay_subscription_id}`)
    .digest('hex');

  if (!safeEqualHex(expected, data.razorpay_signature)) {
    throw new HttpError(
      400,
      'INVALID_PAYMENT_SIGNATURE',
      'That payment could not be verified. If money left your account, contact support before paying again.',
    );
  }

  const updated = await activateRealSubscription(
    req.user,
    data.razorpay_subscription_id,
    data.razorpay_payment_id,
  );
  res.json({ user: await buildUserPayload(updated) });
}

export async function cancelSubscription(req, res) {
  const { entitlements } = await loadEntitlements(req.user);
  if (entitlements.status !== 'ACTIVE') {
    throw new HttpError(400, 'NOT_ACTIVE', 'There’s no active Pro plan to cancel right now.');
  }

  const latest = await prisma.subscription.findFirst({
    where: { userId: req.user.id },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  if (latest && latest.status === 'CANCELLING') {
    throw new HttpError(409, 'ALREADY_CANCELLING', 'Your plan is already set to cancel at the end of this billing period.');
  }

  const active = await prisma.subscription.findFirst({
    where: { userId: req.user.id, status: 'ACTIVE' },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const subscriptionId = active?.razorpaySubscriptionId ?? null;
  if (!active || !subscriptionId) {
    throw new HttpError(400, 'CANCEL_UNAVAILABLE', 'This plan could not be cancelled automatically. Contact support and we will help.');
  }

  if (!subscriptionId.startsWith('mock_')) {
    const razorpay = getRazorpay();
    if (!razorpay) {
      throw new HttpError(503, 'PAYMENTS_NOT_CONFIGURED', 'Card payments are not connected on this server.');
    }
    try {
      // true = cancel at the end of the current billing cycle; access stays until then.
      await razorpay.subscriptions.cancel(subscriptionId, true);
    } catch (error) {
      const description = error?.error?.description || error?.message || 'Razorpay rejected the cancellation.';
      console.error('[shortly] Razorpay cancel failed:', description);
      throw new HttpError(502, 'CANCEL_FAILED', 'Your plan could not be cancelled right now. Try again in a moment.');
    }
  }

  const updated = await prisma.subscription.update({
    where: { id: active.id },
    data: { status: 'CANCELLING' },
  });

  res.json({ subscription: serializeSubscription(updated) });
}

/* ------------------------------------------------------------------ */
/* Razorpay webhooks                                                   */
/* ------------------------------------------------------------------ */

const ACTIVE_EVENTS = new Set([
  'subscription.authenticated',
  'subscription.activated',
  'subscription.charged',
  'subscription.resumed',
]);

const STATUS_BY_EVENT = {
  'subscription.cancelled': 'CANCELLED',
  'subscription.completed': 'COMPLETED',
  'subscription.expired': 'EXPIRED',
  'subscription.halted': 'HALTED',
  'subscription.paused': 'PENDING',
  'subscription.pending': 'PENDING',
};

async function applyActiveEvent(tx, entity, paymentId) {
  const now = new Date();
  const razorpaySubscriptionId = entity?.id;
  if (!razorpaySubscriptionId) return;

  const existing = await tx.subscription.findUnique({ where: { razorpaySubscriptionId } });
  let userId = existing?.userId ?? entity?.notes?.userId ?? null;

  if (!userId && entity?.notes?.email) {
    const byEmail = await tx.user.findUnique({ where: { email: String(entity.notes.email).toLowerCase() } });
    userId = byEmail?.id ?? null;
  }
  if (!userId) return;

  const currentStart = unixToDate(entity.current_start) || existing?.currentStart || now;
  const currentEnd = unixToDate(entity.current_end) || addDays(now, PRO_PERIOD_DAYS);

  if (existing) {
    await tx.subscription.update({
      where: { id: existing.id },
      data: {
        status: 'ACTIVE',
        razorpayPaymentId: paymentId || existing.razorpayPaymentId || null,
        currentStart,
        currentEnd: laterDate(existing.currentEnd, currentEnd),
      },
    });
  } else {
    await tx.subscription.create({
      data: {
        userId,
        status: 'ACTIVE',
        amount: PRICE.amount,
        currency: PRICE.currency,
        razorpaySubscriptionId,
        razorpayPaymentId: paymentId || null,
        currentStart,
        currentEnd,
      },
    });
  }

  const user = await tx.user.findUnique({ where: { id: userId } });
  if (!user) return;
  await tx.user.update({
    where: { id: userId },
    data: {
      plan: 'PRO',
      accessUntil: nextAccessUntil(user, currentEnd),
    },
  });
}

async function applyStatusEvent(tx, status, entity) {
  const razorpaySubscriptionId = entity?.id;
  if (!razorpaySubscriptionId) return;
  const existing = await tx.subscription.findUnique({ where: { razorpaySubscriptionId } });
  if (!existing) return;

  const currentEnd = unixToDate(entity.current_end);
  await tx.subscription.update({
    where: { id: existing.id },
    data: {
      status,
      ...(currentEnd ? { currentEnd: laterDate(existing.currentEnd, currentEnd) } : {}),
    },
  });
}

async function handleWebhookEvent(tx, eventName, body) {
  const subscription = body?.payload?.subscription?.entity ?? null;
  const payment = body?.payload?.payment?.entity ?? null;

  if (ACTIVE_EVENTS.has(eventName) && subscription) {
    await applyActiveEvent(tx, subscription, payment?.id ?? null);
    return;
  }

  if (eventName === 'subscription.charged' && payment?.subscription_id) {
    await applyActiveEvent(tx, { id: payment.subscription_id }, payment.id ?? null);
    return;
  }

  const mapped = STATUS_BY_EVENT[eventName];
  if (mapped && subscription) {
    await applyStatusEvent(tx, mapped, subscription);
  }
}

export async function billingWebhookHandler(req, res) {
  if (!env.razorpay.webhookSecret) {
    res.status(503).json({ error: { code: 'WEBHOOK_NOT_CONFIGURED', message: 'Razorpay webhook secret is not set.' } });
    return;
  }

  const signature = req.get('x-razorpay-signature') || '';
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(typeof req.body === 'string' ? req.body : '');

  const expected = createHmac('sha256', env.razorpay.webhookSecret).update(rawBody).digest('hex');
  if (!safeEqualHex(expected, signature)) {
    res.status(400).json({ error: { code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Webhook signature verification failed.' } });
    return;
  }

  let body;
  try {
    body = JSON.parse(rawBody.toString('utf8'));
  } catch {
    res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Webhook body is not valid JSON.' } });
    return;
  }

  const eventName = String(body?.event || 'unknown');
  const eventId = String(req.get('x-razorpay-event-id') || body?.id || `${eventName}:${Date.now()}`);

  try {
    await prisma.$transaction(async (tx) => {
      try {
        await tx.webhookEvent.create({ data: { id: eventId, provider: 'razorpay', eventType: eventName } });
      } catch (error) {
        if (error?.code === 'P2002') return; // already processed this delivery
        throw error;
      }
      await handleWebhookEvent(tx, eventName, body);
    });
  } catch (error) {
    // Non-2xx makes Razorpay retry the delivery later.
    console.error('[shortly] Webhook processing failed:', error?.message || error);
    res.status(500).json({ error: { code: 'WEBHOOK_FAILED', message: 'Webhook could not be processed.' } });
    return;
  }

  res.json({ received: true });
}
