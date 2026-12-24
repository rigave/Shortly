import { prisma } from '../lib/prisma.js';
import { HttpError, asyncHandler } from '../lib/http.js';
import { SESSION_COOKIE, clearSessionCookie, verifyToken } from '../lib/tokens.js';

async function resolveUser(req, res) {
  const token = req.cookies?.[SESSION_COOKIE];
  const payload = token ? verifyToken(token, 'session') : null;
  if (!payload) return null;
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) {
    clearSessionCookie(res);
    return null;
  }
  return user;
}

export const requireAuth = asyncHandler(async (req, res, next) => {
  const user = await resolveUser(req, res);
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Please log in to continue.');
  req.user = user;
  next();
});

export const optionalAuth = asyncHandler(async (req, res, next) => {
  req.user = await resolveUser(req, res);
  next();
});
