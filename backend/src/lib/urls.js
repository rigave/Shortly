import { env } from '../config/env.js';

export function buildShortUrl(slug) {
  return `${env.shortBaseUrl}/${slug}`;
}

export function shortHostName() {
  try {
    return new URL(env.shortBaseUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function shortOriginHost() {
  try {
    return new URL(env.shortBaseUrl).host.toLowerCase();
  } catch {
    return env.shortHost.toLowerCase();
  }
}

export function isHttpUrl(value) {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (!parsed.hostname) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function normalizeUrl(value) {
  return new URL(value).toString();
}
