import type { Database } from './database';
import type { TokenActivity } from './api-permissions';

export async function recordCall(db: Database, id: string, operation: string, status: number, write: boolean, target?: string) {
  // Store server-selected identifiers only. Read traffic is counted by UTC day.
  const result = await db.prepare(`INSERT INTO api_usage (token_id, day, operation, status)
    VALUES (?, date('now'), ?, ?) ON CONFLICT(token_id, day, operation, status)
    DO UPDATE SET calls = calls + 1 RETURNING calls`)
    .bind(id, operation, status).first<{ calls: number }>();
  if (write) {
    await db.prepare('INSERT INTO api_events (token_id, operation, status, target) VALUES (?, ?, ?, ?)')
      .bind(id, operation, status, target && /^[\w.-]{1,255}$/.test(target) && !/typos_[a-f0-9]{64}/i.test(target) ? target : null).run();
  }
  if (result?.calls === 1) {
    await db.prepare("DELETE FROM api_events WHERE created_at < datetime('now', '-30 days')").run();
    await db.prepare("DELETE FROM api_usage WHERE day < date('now', '-29 days')").run();
  }
}

export async function activity(db: Database, id: string): Promise<TokenActivity> {
  const events = await db.prepare(`SELECT operation, target, status, created_at AS createdAt FROM api_events
    WHERE token_id = ? AND created_at >= datetime('now', '-30 days') ORDER BY id DESC LIMIT 100`)
    .bind(id).all<TokenActivity['events'][number]>();
  const usage = await db.prepare(`SELECT day, operation, status, calls FROM api_usage
    WHERE token_id = ? AND day >= date('now', '-29 days') ORDER BY day DESC, operation, status`)
    .bind(id).all<TokenActivity['usage'][number]>();
  return { events: events.results, usage: usage.results };
}
