import { searchPublishedPosts } from '@/lib/content';
import { getDatabase } from '@/lib/database';

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get('q')?.trim();
  if (!q || q.length > 160) return new Response(null, { status: 400 });
  const db = await getDatabase();
  if (!db) return new Response(null, { status: 503 });
  const slugs = await searchPublishedPosts(db, q);
  return Response.json(slugs, { headers: { 'Cache-Control': 'no-store' } });
}
