import { prisma } from '../lib/prisma.js';
import { buildDayKeys, countOccurrences, dayKey, rangeStart, zeroFilledDays } from '../lib/dayBuckets.js';
import { loadEntitlements, serializeLink } from '../lib/entitlements.js';

const WEEK_DAYS = 7;

export async function getDashboardSummary(req, res) {
  const userId = req.user.id;
  const now = new Date();
  const start = rangeStart(WEEK_DAYS, now);
  const keys = buildDayKeys(WEEK_DAYS, now);

  const [linkStats, activeLinks, recentLinks, weekClicks, { entitlements }] = await Promise.all([
    prisma.link.aggregate({
      where: { userId },
      _count: { _all: true },
      _sum: { clicks: true },
    }),
    prisma.link.count({ where: { userId, isActive: true } }),
    prisma.link.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 5,
    }),
    prisma.click.findMany({
      where: { userId, clickedAt: { gte: start } },
      select: { clickedAt: true },
    }),
    loadEntitlements(req.user, prisma, now),
  ]);

  const counts = countOccurrences(weekClicks, (click) => dayKey(click.clickedAt));
  const clicksByDay = zeroFilledDays(keys, counts);
  const clicksThisWeek = clicksByDay.reduce((total, day) => total + day.clicks, 0);

  res.json({
    totalLinks: linkStats._count._all,
    activeLinks,
    totalClicks: linkStats._sum.clicks || 0,
    clicksThisWeek,
    clicksByDay,
    recentLinks: recentLinks.map(serializeLink),
    entitlements,
  });
}
