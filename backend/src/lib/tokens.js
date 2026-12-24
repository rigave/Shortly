import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const SESSION_COOKIE = 'shortly_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function signSession(userId) {
  return jwt.sign({ sub: userId, purpose: 'session' }, env.jwtSecret, { expiresIn: '30d' });
}

export function verifyToken(token, purpose) {
  if (!token || typeof token !== 'string') return null;
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (!payload || payload.purpose !== purpose || typeof payload.sub !== 'string') return null;
    return payload;
  } catch {
    return null;
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.cookieSecure,
    path: '/',
  };
}

export function setSessionCookie(res, userId) {
  res.cookie(SESSION_COOKIE, signSession(userId), {
    ...cookieOptions(),
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}
