import { prisma } from '../lib/prisma.js';
import { HttpError } from '../lib/http.js';
import { buildShortUrl } from '../lib/urls.js';
import { buildDayKeys, countOccurrences, dayKey, rangeStart, topCounts, zeroFilledDays } from '../lib/dayBuckets.js';

const ALLOWED_DAYS = new Set([7, 14, 30, 90]);
const RECENT_LIMIT = 12;
const TOP_LINKS_LIMIT = 5;

function parseDays(raw) {
  const days = Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(days)) return 7;
  if (ALLOWED_DAYS.has(days)) return days;
  return Math.min(90, Math.max(1, days));
}

function labelFor(value, fallback) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text || fallback;
}

export async function getAnalytics(req, res) {
  const userId = req.user.id;
  const days = parseDays(req.query.days);
  const rawLinkId = typeof req.query.linkId === 'string' ? req.query.linkId.trim() : '';
  const scopedLinkId = rawLinkId && rawLinkId !== 'all' ? rawLinkId : null;

  let scopedLink = null;
  if (scopedLinkId) {
    scopedLink = await prisma.link.findFirst({ where: { id: scopedLinkId, userId } });
    if (!scopedLink) {
      throw new HttpError(404, 'LINK_NOT_FOUND', 'That link could not be found. Pick another link or view all links.');
    }
  }

  const now = new Date();
  const start = rangeStart(days, now);
  const keys = buildDayKeys(days, now);

  const eventWhere = { userId, clickedAt: { gte: start }, ...(scopedLinkId ? { linkId: scopedLinkId } : {}) };

  const [events, recentClicks, allTimeAggregate, topLinks] = await Promise.all([
    prisma.click.findMany({
      where: eventWhere,
      select: { clickedAt: true, referrer: true, device: true, country: true },
    }),
    prisma.click.findMany({
      where: eventWhere,
      orderBy: [{ clickedAt: 'desc' }, { id: 'desc' }],
      take: RECENT_LIMIT,
      select: {
        id: true,
        clickedAt: true,
        referrer: true,
        device: true,
        browser: true,
        country: true,
        link: { select: { id: true, slug: true, longUrl: true } },
      },
    }),
    scopedLink
      ? Promise.resolve({ _sum: { clicks: scopedLink.clicks } })
      : prisma.link.aggregate({ where: { userId }, _sum: { clicks: true } }),
    prisma.link.findMany({
      where: { userId },
      orderBy: [{ clicks: 'desc' }, { createdAt: 'desc' }],
      take: TOP_LINKS_LIMIT,
      select: { id: true, slug: true, longUrl: true, clicks: true },
    }),
  ]);

  const counts = countOccurrences(events, (event) => dayKey(event.clickedAt));
  const clicksByDay = zeroFilledDays(keys, counts);

  res.json({
    scope: scopedLinkId ? 'link' : 'all',
    linkId: scopedLinkId,
    days,
    rangeClicks: events.length,
    allTimeClicks: allTimeAggregate._sum.clicks || 0,
    clicksByDay,
    topReferrers: topCounts(events, (event) => labelFor(event.referrer, 'Direct'), 6),
    devices: topCounts(events, (event) => labelFor(event.device, 'Unknown'), 5),
    countries: topCounts(events, (event) => labelFor(event.country, 'Unknown'), 6),
    recentClicks: recentClicks.map((click) => ({
      id: click.id,
      clickedAt: click.clickedAt.toISOString(),
      referrer: click.referrer ?? null,
      country: click.country ?? null,
      device: click.device ?? null,
      browser: click.browser ?? null,
      link: {
        id: click.link.id,
        slug: click.link.slug,
        shortUrl: buildShortUrl(click.link.slug),
        longUrl: click.link.longUrl,
      },
    })),
    topLinks: topLinks.map((link) => ({
      id: link.id,
      slug: link.slug,
      shortUrl: buildShortUrl(link.slug),
      longUrl: link.longUrl,
      clicks: link.clicks,
    })),
  });
}
