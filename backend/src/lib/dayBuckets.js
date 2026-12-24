export const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight UTC for the day containing `date`. All analytics buckets use UTC. */
export function startOfUtcDay(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

/** Inclusive list of the last `days` UTC days, oldest first, ending today. */
export function buildDayKeys(days, now = new Date()) {
  const today = startOfUtcDay(now);
  const keys = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    keys.push(dayKey(new Date(today.getTime() - offset * DAY_MS)));
  }
  return keys;
}

/** Earliest instant included in a `days`-long range that ends today (UTC). */
export function rangeStart(days, now = new Date()) {
  return new Date(startOfUtcDay(now).getTime() - (days - 1) * DAY_MS);
}

export function countOccurrences(items, pickKey) {
  const counts = new Map();
  for (const item of items) {
    const key = pickKey(item);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

export function zeroFilledDays(keys, counts) {
  return keys.map((date) => ({ date, clicks: counts.get(date) || 0 }));
}

export function topCounts(items, pickKey, limit = 6) {
  const counts = countOccurrences(items, pickKey);
  return [...counts.entries()]
    .map(([name, clicks]) => ({ name, clicks }))
    .sort((a, b) => b.clicks - a.clicks || a.name.localeCompare(b.name))
    .slice(0, limit);
}
