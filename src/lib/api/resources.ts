import { getVisitStats } from '../visit-stats';
import { getAdminHomeData, applyHomeChange } from '../home-manage';
import { check, found, page, readJson, type Context, type Endpoint } from './http';
import { posts } from './posts';
import { entries } from './entries';

async function comments({ db, id, request }: Context) {
  const columns = 'id, slug, nickname, content, parent_id AS parentId, is_admin AS isAdmin, created_at AS createdAt';
  // Only comments on currently public articles, with no contact data.
  const visible = 'slug IN (SELECT slug FROM posts WHERE admin_only=0)';
  if (id) return found(await db.prepare(`SELECT ${columns} FROM comments WHERE id=? AND ${visible}`).bind(id).first());
  const { limit, offset } = page(request);
  const slug = new URL(request.url).searchParams.get('slug');
  const { results } = await db.prepare(`SELECT ${columns} FROM comments WHERE ${visible}
    AND (? IS NULL OR slug=?) ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`).bind(slug, slug, limit, offset).all();
  return { items: results, limit, offset };
}

async function reply(context: Context) {
  const { content } = await readJson(context.request);
  check(typeof content === 'string' && content.trim() && content.length <= 500, 'INVALID_REPLY');
  context.target = context.id;
  const id = crypto.randomUUID();
  found(await context.db.prepare(`INSERT INTO comments (id, slug, nickname, content, parent_id, is_admin)
    SELECT ?, c.slug, 'Admin', ?, c.id, 1 FROM comments c JOIN posts p ON p.slug=c.slug
    WHERE c.id=? AND p.admin_only=0 RETURNING id`).bind(id, content.trim(), context.id).first());
  return { success: true, id };
}

async function deleteComment(context: Context) {
  context.target = context.id;
  found(await context.db.prepare(`DELETE FROM comments WHERE id=? AND slug IN
    (SELECT slug FROM posts WHERE admin_only=0) RETURNING id`).bind(context.id).first());
  return { success: true };
}

async function changeHome(context: Context) {
  const { db, request } = context;
  context.target = await applyHomeChange(db, await readJson(request), request.method === 'DELETE');
  return { success: true };
}

export const endpoints: Endpoint[] = [
  { method: 'GET', path: '/me', operation: 'getIdentity', anyOf: [], run: async ({ token }) => token },
  ...posts, ...entries('daily'), ...entries('moments'),
  { method: 'GET', path: '/comments', operation: 'listComments', list: true, anyOf: ['comments:read'], run: comments },
  { method: 'GET', path: '/comments/{id}', operation: 'getComment', anyOf: ['comments:read'], run: comments },
  { method: 'POST', path: '/comments/{id}', operation: 'replyComment', input: 'Reply', anyOf: ['comments:reply'], run: reply },
  { method: 'DELETE', path: '/comments/{id}', operation: 'deleteComment', anyOf: ['comments:delete'], run: deleteComment },
  { method: 'GET', path: '/home', operation: 'getHome', anyOf: ['home:read'], run: ({ db }) => getAdminHomeData(db) },
  { method: 'PUT', path: '/home', operation: 'updateHome', input: 'Home', anyOf: ['home:update'], run: changeHome },
  { method: 'DELETE', path: '/home', operation: 'deleteHomeItem', input: 'RemoveHome', anyOf: ['home:update'], run: changeHome },
  { method: 'GET', path: '/analytics', operation: 'getAnalytics', anyOf: ['analytics:read'], run: ({ db }) => getVisitStats(db) },
];
