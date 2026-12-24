import { randomBytes } from 'node:crypto';
import { prisma } from './prisma.js';
import { HttpError } from './http.js';

// 3 to 32 lowercase letters/digits; hyphens only between characters, never doubled.
export const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){1,30}[a-z0-9]$/;
export const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export const RESERVED_SLUGS = new Set([
  'api',
  'auth',
  'login',
  'logout',
  'signup',
  'register',
  'dashboard',
  'links',
  'qr',
  'qr-codes',
  'analytics',
  'billing',
  'settings',
  'health',
  'admin',
  'favicon.ico',
  'robots.txt',
  'sitemap.xml',
  'manifest.json',
  'assets',
  'static',
  'public',
  'www',
  'app',
  'go',
  'about',
  'pricing',
  'faq',
  'terms',
  'privacy',
  'support',
  'help',
  'status',
  'callback',
  'oauth',
  'google',
  'mock',
  'shortly',
  'index',
  'index.html',
  'apple-touch-icon.png',
]);

export function isReservedSlug(slug) {
  return RESERVED_SLUGS.has(String(slug || '').toLowerCase());
}

export function randomSlug(length = 6) {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length];
  return out;
}

export async function generateUniqueSlug(db = prisma) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const slug = randomSlug(6 + (attempt > 7 ? 2 : 0));
    if (isReservedSlug(slug)) continue;
    const existing = await db.link.findUnique({ where: { slug }, select: { id: true } });
    if (!existing) return slug;
  }
  throw new HttpError(500, 'SLUG_GENERATION_FAILED', 'A back-half could not be generated. Try again in a moment.');
}
