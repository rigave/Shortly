import { env } from './env.js';

export const PRICE = Object.freeze({
  amount: 9900,
  display: '₹99',
  currency: 'INR',
  interval: 'month',
});

export const TRIAL_DAYS = env.trialDays;
export const TRIAL_LINK_LIMIT = env.trialLinkLimit;
export const PRO_PERIOD_DAYS = 30;
export const PRO_BILLING_CYCLES = 120;

export function addDays(date, days) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function addMilliseconds(date, ms) {
  return new Date(date.getTime() + ms);
}
