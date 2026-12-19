import type { Database } from './database';
import {
  defaultRateLimit, maxExpiryDays, maxNameLength, maxRateLimit, tokenStatus, validScopes,
  type TokenInfo, type TokenSummary,
} from './api-permissions';

type Row = Omit<TokenInfo, 'isActive' | 'isLegacy' | 'scopes'> & {
  scopes: string;
  isActive: number;
  isLegacy: number;
};
const fields = `id, name, token_prefix AS tokenPrefix, created_at AS createdAt,
  last_used_at AS lastUsedAt, expires_at AS expiresAt, is_active AS isActive,
  is_legacy AS isLegacy, scopes, post_range AS postRange, rate_limit AS rateLimit`;

function toInfo(row: Row): TokenInfo {
  const scopes = JSON.parse(row.scopes);
  if (!validScopes(scopes)) throw new Error('Invalid stored scopes');
  return { ...row, scopes, isActive: row.isActive === 1, isLegacy: row.isLegacy === 1 };
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

async function digest(token: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
}

async function issue() {
  const token = 'typos_' + hex(crypto.getRandomValues(new Uint8Array(32)));
  return { token, hash: await digest(token), prefix: token.slice(0, 14) };
}

export async function listApiTokens(db: Database): Promise<TokenSummary[]> {
  const { results } = await db.prepare(`SELECT ${fields},
    COALESCE((SELECT SUM(calls) FROM api_usage WHERE token_id = api_tokens.id AND day = date('now')), 0) AS today
    FROM api_tokens ORDER BY created_at DESC, rowid DESC`).all<Row & { today: number }>();
  return results.map(row => ({ ...toInfo(row), today: row.today }));
}

export class TokenInputError extends Error {}

type Input = Record<string, unknown>;
function settings(input: Input, creating: boolean) {
  const values: Record<string, string | number | null> = {};
  if (creating || 'name' in input) {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > maxNameLength) throw new TokenInputError('name');
    values.name = name;
  }
  if (creating || 'scopes' in input) {
    if (!validScopes(input.scopes) || !input.scopes.length) throw new TokenInputError('scopes');
    values.scopes = JSON.stringify([...new Set(input.scopes)]);
    values.is_legacy = 0;
  }
  if ('postRange' in input) {
    if (input.postRange !== 'own' && input.postRange !== 'all') throw new TokenInputError('postRange');
    values.post_range = input.postRange;
    values.is_legacy = 0;
  }
  if (creating || 'rateLimit' in input) {
    const rate = input.rateLimit === undefined ? defaultRateLimit : input.rateLimit;
    if (typeof rate !== 'number' || !Number.isInteger(rate) || rate < 1 || rate > maxRateLimit) throw new TokenInputError('rateLimit');
    values.rate_limit = rate;
  }
  if (creating || 'expiresInDays' in input) {
    const days = input.expiresInDays === undefined ? 90 : input.expiresInDays;
    if (days !== null && (typeof days !== 'number' || !Number.isInteger(days) || days < 0 || days > maxExpiryDays)) {
      throw new TokenInputError('expiresInDays');
    }
    values.expires_at = days ? new Date(Date.now() + days * 86400000).toISOString().slice(0, 19).replace('T', ' ') : null;
  }
  if ('isActive' in input) {
    if (typeof input.isActive !== 'boolean') throw new TokenInputError('isActive');
    values.is_active = Number(input.isActive);
  }
  return values;
}

export async function createApiToken(db: Database, input: Input) {
  const values = settings(input, true);
  const id = crypto.randomUUID();
  const { token, hash, prefix } = await issue();
  const columns = Object.keys(values);
  await db.prepare(`INSERT INTO api_tokens (id, token_hash, token_prefix, ${columns.join(', ')})
    VALUES (?, ?, ?, ${columns.map(() => '?').join(', ')})`).bind(id, hash, prefix, ...Object.values(values)).run();
  return { token, id };
}

export async function changeApiToken(db: Database, id: string, input: Input) {
  const values = settings(input, false);
  let token: string | undefined;
  if (input.rotate === true) {
    const secret = await issue();
    token = secret.token;
    values.token_hash = secret.hash;
    values.token_prefix = secret.prefix;
  }
  const keys = Object.keys(values);
  if (!keys.length) throw new TokenInputError('settings');
  const row = await db.prepare(`UPDATE api_tokens SET ${keys.map(k => k + ' = ?').join(', ')} WHERE id = ? RETURNING id`)
    .bind(...Object.values(values), id).first();
  return row && { id, token };
}

export async function deleteApiToken(db: Database, id: string) {
  return db.prepare('DELETE FROM api_tokens WHERE id = ? RETURNING id').bind(id).first();
}

export function bearerToken(request: Request) {
  return request.headers.get('authorization')?.match(/^Bearer\s+(typos_[0-9a-f]{64})$/i)?.[1];
}

// Check lifecycle and consume one fixed-window slot in the same statement.
export async function authenticate(db: Database, token: string, now = Date.now()) {
  const hash = await digest(token);
  const minute = Math.floor(now / 60000);
  const row = await db.prepare(`UPDATE api_tokens SET last_used_at = datetime('now'),
      minute_count = CASE WHEN minute_bucket = ? THEN minute_count + 1 ELSE 1 END,
      minute_bucket = ?
    WHERE token_hash = ? AND is_active = 1 AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
      AND (minute_bucket IS NOT ? OR minute_count < rate_limit)
    RETURNING ${fields}`).bind(minute, minute, hash, minute).first<Row>();
  if (row) return { token: toInfo(row) };
  const current = await db.prepare(`SELECT ${fields}, minute_count, minute_bucket FROM api_tokens WHERE token_hash = ?`)
    .bind(hash).first<Row & { minute_count: number; minute_bucket: number }>();
  if (current && current.minute_bucket === minute && current.minute_count >= current.rateLimit &&
      tokenStatus(toInfo(current), now) === 'active') {
    return { retry: Math.ceil(((minute + 1) * 60000 - now) / 1000) };
  }
  return null;
}
