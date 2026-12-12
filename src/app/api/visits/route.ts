import { getDatabase } from '@/lib/database';
import { requireAdmin } from '@/lib/admin-auth';
import { getVisitStats, recordVisit } from '@/lib/visit-stats';

export async function GET(request: Request) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  try {
    const db = await getDatabase();
    if (db) return Response.json(await getVisitStats(db), { headers: { 'Cache-Control': 'no-store' } });
  } catch { /* A missing migration must leave the other dashboard panels accessible. */ }
  return new Response(null, { status: 503 });
}

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') !== 'same-origin' ||
      request.headers.get('content-type') !== 'application/json') return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null);
  if (typeof body?.moments !== 'boolean') return new Response(null, { status: 400 });
  try {
    const db = await getDatabase();
    if (db) {
      const day = await recordVisit(db, body.lastDay, body.moments);
      const count = body.moments ? await db.prepare('SELECT SUM(moments) AS total FROM visit_stats').first<{total:number}>() : null;
      return Response.json({ day, moments: count?.total });
    }
  } catch { /* Statistics are optional on older databases. */ }
  return new Response(null, { status: 503 });
}
