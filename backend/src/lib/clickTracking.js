import { createHmac } from 'node:crypto';
import { UAParser } from 'ua-parser-js';
import { env } from '../config/env.js';
import { prisma } from './prisma.js';
import { parseCookiesHeader } from './http.js';

const BOT_PATTERN =
  /googlebot|bingbot|yandexbot|duckduckbot|baiduspider|slurp|bingpreview|facebookexternalhit|embedly|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|pinterest|applebot|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|crawler|spider|headlesschrome|phantomjs|lighthouse|pagespeed/i;

const COUNTRY_CODES_SKIP = new Set(['XX', 'T1', 'A1', 'A2', 'O1']);

let regionNames = null;
try {
  regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
} catch {
  regionNames = null;
}

export function isBot(userAgent) {
  if (!userAgent || !userAgent.trim()) return true;
  return BOT_PATTERN.test(userAgent);
}

export function hashVisitorIp(ip) {
  if (!ip) return null;
  return createHmac('sha256', env.ipHashSalt).update(ip).digest('hex').slice(0, 32);
}

export function referrerHostname(header, ownHostname) {
  if (!header) return null;
  try {
    const hostname = new URL(header).hostname.toLowerCase().replace(/^www\./, '');
    if (!hostname) return null;
    if (ownHostname && hostname === ownHostname.replace(/^www\./, '')) return null;
    return hostname;
  } catch {
    return null;
  }
}

function countryName(raw) {
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  if (!code || COUNTRY_CODES_SKIP.has(code)) return null;
  if (/^[A-Z]{2}$/.test(code) && regionNames) {
    try {
      const name = regionNames.of(code);
      if (name && name !== code) return name;
    } catch {
      // fall through to the raw code
    }
  }
  return code;
}

function decodeCity(raw) {
  if (!raw) return null;
  try {
    const value = decodeURIComponent(raw).trim();
    return value || null;
  } catch {
    return String(raw).trim() || null;
  }
}

export function describeDevice(userAgent) {
  try {
    const result = new UAParser(userAgent).getResult();
    const type = result.device?.type || '';
    let device = 'Desktop';
    if (type === 'mobile') device = 'Mobile';
    else if (type === 'tablet') device = 'Tablet';
    else if (type && type !== 'desktop') device = 'Other';
    return {
      device,
      browser: result.browser?.name || null,
      os: result.os?.name || null,
    };
  } catch {
    return { device: 'Unknown', browser: null, os: null };
  }
}

function readHeader(req, name) {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

export function extractClickMeta(req, userAgent) {
  const { device, browser, os } = describeDevice(userAgent);
  return {
    referrer: referrerHostname(req.get('referer') || req.get('referrer'), env.shortHost.split(':')[0]),
    device,
    browser,
    os,
    country: countryName(readHeader(req, 'cf-ipcountry') || readHeader(req, 'x-vercel-ip-country')),
    city: decodeCity(readHeader(req, 'cf-ipcity') || readHeader(req, 'x-vercel-ip-city')),
    ipHash: hashVisitorIp(req.ip || req.socket?.remoteAddress || null),
  };
}

/**
 * Fire-and-forget: a slow or failed analytics write must never delay or break a redirect.
 */
export function recordClick(link, meta) {
  const clickedAt = new Date();
  prisma
    .$transaction([
      prisma.link.update({
        where: { id: link.id },
        data: { clicks: { increment: 1 }, lastClickedAt: clickedAt },
      }),
      prisma.click.create({
        data: {
          linkId: link.id,
          userId: link.userId,
          clickedAt,
          referrer: meta.referrer,
          device: meta.device,
          browser: meta.browser,
          os: meta.os,
          country: meta.country,
          city: meta.city,
          ipHash: meta.ipHash,
        },
      }),
    ])
    .catch((error) => {
      console.error('[shortly] Click tracking failed:', error?.message || error);
    });
}

export { parseCookiesHeader };
