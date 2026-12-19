import { warmPostRenderCache } from '../content';
import { postPayloadFromJson, postPayloadFromMarkdown, type PostPayload } from '../post-payload';
import { ApiError, check, dateValue, found, imageValue, page, readJson, readText, requireScope, type Context, type Endpoint } from './http';

const columns = 'slug, title, date, description, category, cover, admin_only AS adminOnly, updated_at AS updatedAt';
type Post = Omit<PostPayload, 'adminOnly'> & { adminOnly: number; updatedAt: string };

async function read({ db, token, request, id }: Context) {
  const { limit, offset } = page(request);
  const conditions: string[] = [];
  const args: string[] = [];
  if (token.scopes.includes('posts:read')) conditions.push('admin_only = 0');
  if (token.scopes.includes('posts:read-private')) {
    if (token.postRange === 'own') {
      conditions.push('(admin_only = 1 AND creator_token_id = ?)');
      args.push(token.id);
    } else conditions.push('admin_only = 1');
  }
  const where = '(' + conditions.join(' OR ') + ')';
  if (id) {
    const post = found(await db.prepare(`SELECT ${columns}, content FROM posts WHERE slug = ? AND ${where}`)
      .bind(id, ...args).first<Post>());
    return { ...post, adminOnly: Boolean(post.adminOnly) };
  }
  const result = await db.prepare(`SELECT ${columns} FROM posts WHERE ${where}
    ORDER BY updated_at DESC, created_at DESC, slug DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset).all<Omit<Post, 'content'>>();
  return { items: result.results.map(post => ({ ...post, adminOnly: Boolean(post.adminOnly) })), limit, offset };
}

async function parse(request: Request): Promise<PostPayload> {
  let post: PostPayload;
  try {
    post = request.headers.get('content-type')?.toLowerCase().includes('application/json')
      ? postPayloadFromJson(await readJson(request))
      : postPayloadFromMarkdown(await readText(request));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'INVALID_POST');
  }
  check(post.content.trim() && post.title.trim() && post.title.length <= 300 &&
    post.description.length <= 2000 && post.category.length <= 500 && post.slug.length <= 200, 'INVALID_POST');
  if (post.date) dateValue(post.date);
  post.cover = imageValue(post.cover);
  return post;
}

async function write(context: Context) {
  const { db, request, token, id } = context;
  const post = await parse(request);
  const slug = id || post.slug;
  check(/^[a-zA-Z0-9_-]{1,200}$/.test(slug), 'INVALID_SLUG');
  context.target = slug;
  const current = await db.prepare('SELECT admin_only, creator_token_id FROM posts WHERE slug = ?')
    .bind(slug).first<{ admin_only: number; creator_token_id: string | null }>();
  const publish = token.scopes.includes('posts:publish');
  const fields = [post.title, post.date ?? null, post.description, post.category, post.content, post.cover];
  if (current) {
    context.operation = 'updatePost';
    requireScope(token, 'posts:update');
    if (token.postRange === 'own' && current.creator_token_id !== token.id) throw new ApiError(403, 'OUT_OF_RANGE');
    const hidden = post.adminOnly ?? Boolean(current.admin_only);
    if (!hidden || !current.admin_only) requireScope(token, 'posts:publish');
    // Recheck both attributes on the write so a concurrent publish or replacement wins.
    const updated = await db.prepare(`UPDATE posts SET title=?, date=COALESCE(?, date), description=?, category=?, content=?, cover=?,
      admin_only=?, updated_at=strftime('%Y-%m-%d %H:%M:%f','now')
      WHERE slug=? AND admin_only=? AND creator_token_id IS ? RETURNING slug`)
      .bind(...fields, Number(hidden), slug, current.admin_only, current.creator_token_id).first();
    if (!updated) throw new ApiError(409, 'POST_CHANGED');
  } else {
    if (id) throw new ApiError(404, 'NOT_FOUND');
    context.operation = 'createPost';
    requireScope(token, 'posts:create');
    const hidden = post.adminOnly ?? !publish;
    if (!hidden) requireScope(token, 'posts:publish');
    const created = await db.prepare(`INSERT INTO posts
      (slug, title, date, description, category, content, cover, admin_only, creator_token_id)
      VALUES (?, ?, COALESCE(?, date('now')), ?, ?, ?, ?, ?, ?) ON CONFLICT(slug) DO NOTHING RETURNING slug`)
      .bind(slug, ...fields, Number(hidden), token.id).first();
    if (!created) throw new ApiError(409, 'POST_CHANGED');
  }
  await warmPostRenderCache(db, slug, post.content);
  return { success: true, slug };
}

async function remove(context: Context) {
  const { db, id, token } = context;
  context.target = id;
  const own = token.postRange === 'own';
  found(await db.prepare(`DELETE FROM posts WHERE slug = ?${own ? ' AND creator_token_id = ?' : ''} RETURNING slug`)
    .bind(...(own ? [id, token.id] : [id])).first());
  return { success: true };
}

export const posts: Endpoint[] = [
  { method: 'GET', path: '/posts', operation: 'listPosts', list: true, anyOf: ['posts:read', 'posts:read-private'], run: read },
  { method: 'GET', path: '/posts/{id}', operation: 'getPost', anyOf: ['posts:read', 'posts:read-private'], run: read },
  { method: 'POST', path: '/posts', operation: 'savePost', input: 'Post', anyOf: ['posts:create', 'posts:update'], run: write },
  { method: 'PUT', path: '/posts/{id}', operation: 'updatePost', input: 'Post', anyOf: ['posts:update'], run: write },
  { method: 'DELETE', path: '/posts/{id}', operation: 'deletePost', anyOf: ['posts:delete'], run: remove },
];
