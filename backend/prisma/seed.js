/**
 * Development seed for Shortly.
 *
 * Creates ONE demo account (demo@shortly.app / demo1234) with a live trial and
 * sample links whose destinations all point at example.com. Analytics events
 * are synthetic. Never run this against a production database unless you
 * really mean to: set ALLOW_PROD_SEED=true to override the guard.
 */
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { env } from '../src/config/env.js';

const prisma = new PrismaClient();
const DAY_MS = 24 * 60 * 60 * 1000;

if (env.isProd && process.env.ALLOW_PROD_SEED !== 'true') {
  console.error('[seed] Refusing to seed a production database. This script is for local development and demos only.');
  process.exit(1);
}

const DEMO = {
  name: 'Demo User',
  email: 'demo@shortly.app',
  password: 'demo1234',
  trialDaysTotal: 14,
  trialDaysLeft: 9,
};

const SAMPLE_LINKS = [
  {
    slug: 'launch-notes',
    longUrl: 'https://example.com/blog/product-launch-notes',
    title: 'Product launch notes',
    isActive: true,
    daysAgo: 1,
    clicks: 34,
  },
  {
    slug: 'spring-menu',
    longUrl: 'https://example.com/menu/spring-specials',
    title: 'Spring menu',
    isActive: true,
    daysAgo: 3,
    clicks: 21,
  },
  {
    slug: 'portfolio-2026',
    longUrl: 'https://example.com/portfolio/case-studies',
    title: 'Portfolio case studies',
    isActive: true,
    daysAgo: 5,
    clicks: 18,
  },
  {
    slug: 'feedback-form',
    longUrl: 'https://example.com/forms/customer-feedback',
    title: 'Customer feedback form',
    isActive: true,
    daysAgo: 7,
    clicks: 12,
  },
  {
    slug: 'docs-quickstart',
    longUrl: 'https://example.com/docs/getting-started',
    title: 'Docs quickstart',
    isActive: true,
    daysAgo: 9,
    clicks: 9,
  },
  {
    slug: 'event-rsvp',
    longUrl: 'https://example.com/events/community-meetup',
    title: 'Community meetup RSVP',
    isActive: false,
    daysAgo: 11,
    clicks: 7,
  },
];

const REFERRERS = [
  null,
  null,
  null,
  'google.com',
  'google.com',
  'instagram.com',
  'instagram.com',
  'linkedin.com',
  'x.com',
  'news.ycombinator.com',
];

const DEVICES = [
  { device: 'Mobile', browser: 'Chrome', os: 'Android' },
  { device: 'Mobile', browser: 'Chrome', os: 'Android' },
  { device: 'Mobile', browser: 'Safari', os: 'iOS' },
  { device: 'Desktop', browser: 'Chrome', os: 'Windows' },
  { device: 'Desktop', browser: 'Chrome', os: 'macOS' },
  { device: 'Desktop', browser: 'Firefox', os: 'Windows' },
  { device: 'Desktop', browser: 'Edge', os: 'Windows' },
  { device: 'Desktop', browser: 'Safari', os: 'macOS' },
  { device: 'Tablet', browser: 'Safari', os: 'iOS' },
];

const PLACES = [
  { country: 'India', city: 'Ahmedabad' },
  { country: 'India', city: 'Mumbai' },
  { country: 'India', city: 'Bengaluru' },
  { country: 'United States', city: 'San Francisco' },
  { country: 'United States', city: 'New York' },
  { country: 'United Kingdom', city: 'London' },
  { country: 'Germany', city: 'Berlin' },
  { country: 'Singapore', city: 'Singapore' },
  { country: 'Australia', city: 'Sydney' },
];

function startOfUtcDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function buildClicks(link) {
  const now = new Date();
  const today = startOfUtcDay(now);
  const total = link.clicks;
  const clicks = [];

  for (let i = 0; i < total; i += 1) {
    // First few events are recent so the dashboard's 7-day chart is never empty,
    // then events spread back over the 14-day window.
    let offset;
    if (i === 0) offset = 0;
    else if (i === 1 && link.clicks > 8) offset = 0;
    else if (i === 2 && total > 14) offset = 1;
    else offset = (i * 5 + link.slug.length) % 14;

    const hour = 8 + ((i * 7 + link.slug.length) % 12);
    const minute = (i * 13) % 60;
    const base = new Date(today.getTime() - offset * DAY_MS + hour * 60 * 60 * 1000 + minute * 60 * 1000);
    const clickedAt = Math.min(base.getTime(), now.getTime() - (i + 2) * 61_000);

    const referrer = REFERRERS[(i + link.slug.length) % REFERRERS.length];
    const device = DEVICES[(i * 3 + link.clicks) % DEVICES.length];
    const place = PLACES[(i * 5 + link.slug.length) % PLACES.length];
    const ipHash = createHash('sha256').update(`shortly-seed:${link.slug}:${i}`).digest('hex').slice(0, 32);

    clicks.push({
      clickedAt: new Date(clickedAt),
      referrer,
      device: device.device,
      browser: device.browser,
      os: device.os,
      country: place.country,
      city: place.city,
      ipHash,
    });
  }

  return clicks;
}

async function main() {
  const now = new Date();
  const passwordHash = await bcrypt.hash(DEMO.password, 11);

  const summary = await prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email: DEMO.email },
      update: {
        name: DEMO.name,
        passwordHash,
        plan: 'FREE',
        accessUntil: null,
        trialEndsAt: new Date(now.getTime() + DEMO.trialDaysLeft * DAY_MS),
        trialDaysTotal: DEMO.trialDaysTotal,
      },
      create: {
        name: DEMO.name,
        email: DEMO.email,
        passwordHash,
        plan: 'FREE',
        trialEndsAt: new Date(now.getTime() + DEMO.trialDaysLeft * DAY_MS),
        trialDaysTotal: DEMO.trialDaysTotal,
      },
    });

    // Idempotent re-seed: wipe only this demo account's data.
    await tx.link.deleteMany({ where: { userId: user.id } });
    await tx.subscription.deleteMany({ where: { userId: user.id } });

    let clickTotal = 0;

    for (const sample of SAMPLE_LINKS) {
      const clicks = buildClicks(sample);
      const createdAt = new Date(now.getTime() - sample.daysAgo * DAY_MS);
      const lastClickedAt = clicks.reduce(
        (latest, click) => (click.clickedAt.getTime() > latest.getTime() ? click.clickedAt : latest),
        clicks[0].clickedAt,
      );

      const link = await tx.link.create({
        data: {
          userId: user.id,
          slug: sample.slug,
          longUrl: sample.longUrl,
          title: sample.title,
          isActive: sample.isActive,
          clicks: clicks.length,
          lastClickedAt,
          createdAt,
          updatedAt: createdAt,
        },
      });

      await tx.click.createMany({
        data: clicks.map((click) => ({ ...click, linkId: link.id, userId: user.id })),
      });

      clickTotal += clicks.length;
    }

    return {
      userId: user.id,
      links: SAMPLE_LINKS.length,
      clicks: clickTotal,
    };
  });

  console.log('[seed] Demo workspace is ready (local development only).');
  console.log(`[seed] Email:    ${DEMO.email}`);
  console.log(`[seed] Password: ${DEMO.password}`);
  console.log(`[seed] Seeded ${summary.links} sample links and ${summary.clicks} synthetic clicks (destinations use example.com).`);
  console.log('[seed] Note: this account uses a fixed password, so never run the seed against production data.');
}

main()
  .catch((error) => {
    console.error('[seed] Failed:', error?.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
