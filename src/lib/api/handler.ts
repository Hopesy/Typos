import { getDatabase } from '../database';
import { authenticate, bearerToken } from '../api-tokens';
import { recordCall } from '../api-audit';
import { HomeManageError } from '../home-manage';
import { ApiError, type Context, type Endpoint } from './http';

function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

function error(status: number, code: string, headers?: Record<string, string>) {
  return json({ error: code }, status, headers);
}

export async function handleApi(request: Request, segments: string[], endpoints: Endpoint[]) {
  const [resource, id = ''] = segments;
  const path = '/' + resource + (segments.length === 2 ? '/{id}' : '');
  if (segments.length > 2 || !resource) return error(404, 'NOT_FOUND');
  const routes = endpoints.filter(route => route.path === path);
  if (!routes.length) return error(404, 'NOT_FOUND');
  const route = routes.find(r => r.method === request.method || (request.method === 'HEAD' && r.method === 'GET'));
  if (!route) return error(405, 'METHOD_NOT_ALLOWED', { Allow: routes.map(r => r.method).join(', ') });
  const secret = bearerToken(request);
  if (!secret) return error(401, 'INVALID_TOKEN');
  try {
    const db = await getDatabase();
    if (!db) return error(503, 'DATABASE_UNAVAILABLE');
    const auth = await authenticate(db, secret);
    if (!auth) return error(401, 'INVALID_TOKEN');
    if (!auth.token) return error(429, 'RATE_LIMITED', { 'Retry-After': String(auth.retry) });
    const token = auth.token;
    const context: Context = { db, token, request, id, operation: route.operation };
    let response: Response;
    try {
      if (route.anyOf.length && !route.anyOf.some(scope => token.scopes.includes(scope))) {
        throw new ApiError(403, 'SCOPE_REQUIRED');
      }
      if (id && (id.length > 255 || /[\x00-\x1f/\\]/.test(id))) throw new ApiError(400, 'INVALID_ID');
      response = json(await route.run(context));
    } catch (e) {
      if (e instanceof ApiError) response = error(e.status, e.code);
      else if (e instanceof HomeManageError) response = error(e.statusCode, e.code);
      else response = error(500, 'REQUEST_FAILED');
    }
    try {
      await recordCall(db, token.id, context.operation, response.status, route.method !== 'GET', context.target);
    } catch {
      // Retrying a committed write on a logging failure can duplicate content.
      console.error('API activity unavailable', route.operation, response.status);
    }
    return response;
  } catch {
    return error(503, 'DATABASE_UNAVAILABLE');
  }
}
