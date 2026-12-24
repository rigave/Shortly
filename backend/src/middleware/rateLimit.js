import { rateLimit } from 'express-rate-limit';

function limitHandler(code, message) {
  return (req, res) => {
    res.status(429).json({ error: { code, message } });
  };
}

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 900,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitHandler('RATE_LIMITED', 'Too many requests. Wait a moment and try again.'),
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitHandler('RATE_LIMITED', 'Too many sign-in attempts. Wait a few minutes and try again.'),
});

export const linkCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitHandler('RATE_LIMITED', 'You are creating links very quickly. Wait a moment and try again.'),
});
