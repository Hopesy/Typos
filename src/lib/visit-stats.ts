import type { Database } from './database';

export type VisitStats = { total: number; views: number[]; browsers: number[] };

export function visitDay(now = Date.now()) {
  return new Date(now + 8 * 3600_000).toISOString().slice(0, 10);
}

export async function recordVisit(db: Database, lastDay: string | undefined, moments: boolean, now = Date.now()) {
  const day = visitDay(now);
  await db.prepare(`
    INSERT INTO visit_stats(day, views, browsers, moments) VALUES (?, 1, ?, ?)
    ON CONFLICT(day) DO UPDATE SET
      views = views + 1, browsers = browsers + excluded.browsers, moments = moments + excluded.moments
  `).bind(day, lastDay === day ? 0 : 1, moments ? 1 : 0).run();
  return day;
}

export async function getVisitStats(db: Database, now = Date.now()): Promise<VisitStats> {
  const days = Array.from({ length: 30 }, (_, i) => visitDay(now - (29 - i) * 86400_000));
  const [all, rows] = await Promise.all([
    db.prepare('SELECT SUM(views) AS total FROM visit_stats').first<{ total: number }>(),
    db.prepare('SELECT day, views, browsers FROM visit_stats WHERE day BETWEEN ? AND ?')
      .bind(days[0], days[29]).all<{ day: string; views: number; browsers: number }>(),
  ]);
  const lookup = new Map(rows.results.map(row => [row.day, row]));
  return {
    total: all?.total ?? 0,
    views: days.map(day => lookup.get(day)?.views ?? 0),
    browsers: days.map(day => lookup.get(day)?.browsers ?? 0),
  };
}
