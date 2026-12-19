import type { Database } from '../database';
import type { Scope, TokenInfo } from '../api-permissions';
import { sanitizeHomeUrl } from '../home-manage';

export type Context = {
  db: Database;
  token: TokenInfo;
  request: Request;
  id: string;
  target?: string;
  operation: string;
};

export type Endpoint = {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  operation: string;
  anyOf: Scope[];
  input?: 'Post' | 'Daily' | 'Moment' | 'Reply' | 'Home' | 'RemoveHome';
  list?: boolean;
  run: (context: Context) => Promise<unknown>;
};

export class ApiError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

export function requireScope(token: TokenInfo, scope: Scope) {
  if (!token.scopes.includes(scope)) throw new ApiError(403, 'SCOPE_REQUIRED');
}

export function check(condition: unknown, code = 'INVALID_INPUT'): asserts condition {
  if (!condition) throw new ApiError(400, code);
}

export function found<T>(value: T | null): T {
  if (value == null) throw new ApiError(404, 'NOT_FOUND');
  return value;
}

export function page(request: Request) {
  const params = new URL(request.url).searchParams;
  const limit = Number(params.get('limit') ?? 20);
  const offset = Number(params.get('offset') ?? 0);
  check(Number.isInteger(limit) && limit > 0 && limit <= 100 && Number.isSafeInteger(offset) && offset >= 0, 'INVALID_PAGE');
  return { limit, offset };
}

export async function readText(request: Request) {
  const max = 1024 * 1024;
  const reader = request.body?.getReader();
  check(reader, 'EMPTY_BODY');
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > max) {
      await reader.cancel();
      throw new ApiError(413, 'BODY_TOO_LARGE');
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const raw = await readText(request);
  try {
    const data = JSON.parse(raw);
    check(data && typeof data === 'object' && !Array.isArray(data));
    return data;
  } catch {
    throw new ApiError(400, 'INVALID_JSON');
  }
}

export function dateValue(date: string) {
  check(/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date, 'INVALID_DATE');
  return date;
}

export function imageValue(value: unknown) {
  check(value === undefined || typeof value === 'string', 'INVALID_IMAGE');
  const url = sanitizeHomeUrl(value, { allowEmpty: true });
  check(url !== null, 'INVALID_IMAGE');
  return url;
}
