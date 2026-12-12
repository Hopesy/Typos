import { requireAdmin } from '@/lib/admin-auth';
import { bookmarkUrl } from '@/lib/bookmark';
import { getPostBySlug } from '@/lib/content';
import { getDatabase } from '@/lib/database';
import { getBookmark } from '@/lib/fetch-bookmark';

async function publicContent(post: unknown, daily: unknown) {
  if (typeof post === 'string') return (await getPostBySlug(post)).content;
  if (typeof daily === 'string') {
    const db = await getDatabase();
    const row = await db?.prepare('SELECT content FROM daily WHERE filename = ?')
      .bind(daily).first<{ content: string }>();
    return row?.content;
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const raw = body?.url;
  const url = typeof raw === 'string' && bookmarkUrl(raw);
  if (!url) return new Response(null, { status: 400 });

  // 草稿要求管理员会话。公开入口仅解析指定公开文章或日常中已有的完整网址。
  if (body.post || body.daily) {
    const content = await publicContent(body.post, body.daily).catch(() => null);
    if (!content?.split('\n').some(line => line.trim() === raw || line.trim() === '<' + raw + '>')) {
      return new Response(null, { status: 404 });
    }
  } else {
    const denied = await requireAdmin(request);
    if (denied) return denied;
  }

  const data = await getBookmark(url);
  return Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
}
