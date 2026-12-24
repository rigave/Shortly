import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../lib/http.js';
import { addDays, TRIAL_DAYS } from '../config/constants.js';
import { parseOrThrow, EMAIL_REGEX } from '../lib/validation.js';
import { buildUserPayload } from '../lib/entitlements.js';
import { clearSessionCookie, setSessionCookie } from '../lib/tokens.js';
import { env } from '../config/env.js';

const BCRYPT_ROUNDS = 11;

const signupSchema = z.object({
  name: z
    .string({ error: 'Enter your name.' })
    .trim()
    .min(2, 'Enter your name so we know whose links these are.')
    .max(60, 'Keep your name under 60 characters.'),
  email: z
    .string({ error: 'Enter your email address.' })
    .trim()
    .min(1, 'Enter your email address.')
    .max(254, 'That email address is too long.')
    .regex(EMAIL_REGEX, 'Enter a valid email address, like you@example.com.'),
  password: z
    .string({ error: 'Choose a password.' })
    .min(8, 'Use at least 8 characters.')
    .max(72, 'Use 72 characters or fewer.')
    .refine((value) => /[a-zA-Z]/.test(value) && /[0-9]/.test(value), 'Include at least one letter and one number.'),
});

const loginSchema = z.object({
  email: z
    .string({ error: 'Enter your email address.' })
    .trim()
    .min(1, 'Enter your email address.')
    .regex(EMAIL_REGEX, 'Enter a valid email address, like you@example.com.'),
  password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.'),
});

export async function signup(req, res) {
  const data = parseOrThrow(signupSchema, req.body);
  const email = data.email.toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Log in instead.', {
      email: 'That email is already registered. Try logging in.',
    });
  }

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
  const now = new Date();
  let user;
  try {
    user = await prisma.user.create({
      data: {
        name: data.name,
        email,
        passwordHash,
        plan: 'FREE',
        trialEndsAt: addDays(now, TRIAL_DAYS),
        trialDaysTotal: TRIAL_DAYS,
      },
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Log in instead.', {
        email: 'That email is already registered. Try logging in.',
      });
    }
    throw error;
  }

  setSessionCookie(res, user.id);
  res.status(201).json({ user: await buildUserPayload(user) });
}

export async function login(req, res) {
  const data = parseOrThrow(loginSchema, req.body);
  const email = data.email.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !user.passwordHash) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'That email and password don’t match. Check them and try again.');
  }
  const ok = await bcrypt.compare(data.password, user.passwordHash);
  if (!ok) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'That email and password don’t match. Check them and try again.');
  }

  setSessionCookie(res, user.id);
  res.json({ user: await buildUserPayload(user) });
}

export async function me(req, res) {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  res.json({ user: await buildUserPayload(req.user) });
}

export async function logout(req, res) {
  clearSessionCookie(res);
  res.status(204).end();
}

export async function googleUnavailable(req, res) {
  if (env.googleAuthEnabled) {
    res.redirect(`${env.clientUrl}/login?error=google`);
    return;
  }
  res.status(404).json({
    error: { code: 'GOOGLE_AUTH_DISABLED', message: 'Google sign-in is not configured on this server.' },
  });
}

export function googleCallbackHandler(req, res) {
  if (!req.user) {
    res.redirect(`${env.clientUrl}/login?error=google`);
    return;
  }
  // The callback runs in the user's browser, so the session cookie can be set
  // here and the SPA only has to call /api/auth/me on /auth/callback.
  setSessionCookie(res, req.user.id);
  res.redirect(`${env.clientUrl}/auth/callback`);
}
