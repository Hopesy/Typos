import { requireAdmin } from '@/lib/admin-auth';
import { getDatabase } from '@/lib/database';
import { activity } from '@/lib/api-audit';
import { createApiToken, changeApiToken, deleteApiToken, listApiTokens, TokenInputError } from '@/lib/api-tokens';
import { adminApiError } from '@/lib/admin-api-errors';

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function manage(request: Request) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  try {
    const db = await getDatabase();
    if (!db) return json(adminApiError('TOKEN_DATABASE_UNAVAILABLE'), 503);
    if (request.method === 'GET') {
      const id = new URL(request.url).searchParams.get('activity');
      return json(id ? await activity(db, id) : { tokens: await listApiTokens(db) });
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json(adminApiError('INVALID_JSON'), 400);
    if (request.method === 'POST') return json({ success: true, ...await createApiToken(db, body) });
    if (typeof body.id !== 'string' || !body.id) return json(adminApiError('TOKEN_ID_REQUIRED'), 400);
    const result = request.method === 'PATCH'
      ? await changeApiToken(db, body.id, body)
      : await deleteApiToken(db, body.id);
    return result ? json({ success: true, ...result }) : json({ code: 'TOKEN_NOT_FOUND' }, 404);
  } catch (error) {
    if (error instanceof TokenInputError) return json({ code: 'INVALID_TOKEN_SETTINGS', field: error.message }, 400);
    return json(adminApiError('TOKEN_DATABASE_UNAVAILABLE'), 503);
  }
}

export { manage as GET, manage as POST, manage as PATCH, manage as DELETE };
