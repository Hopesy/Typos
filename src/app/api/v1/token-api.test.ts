import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTestDatabase } from '@/lib/test-database';
import { presets, scopes } from '@/lib/api-permissions';
import { createAdminSessionToken } from '@/lib/admin-auth';
import { saveAdminItem } from '@/lib/admin-content';
import { GET as manage } from '../admin/tokens/route';
import { GET as dispatch } from './[...segments]/route';

const getDatabase = vi.hoisted(() => vi.fn());
vi.mock('@/lib/database', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/database')>(), getDatabase, getTyposEnv: async () => ({}),
}));
vi.mock('@/lib/content', () => ({ warmPostRenderCache: async () => {} }));

let store: ReturnType<typeof createTestDatabase>;
let session: string;
const legacy = 'typos_' + '0'.repeat(64);

beforeEach(async () => {
  vi.stubEnv('ADMIN_SESSION_SECRET', crypto.randomUUID());
  session = await createAdminSessionToken();
  store = createTestDatabase();
  getDatabase.mockResolvedValue(store.db);
  for (const file of readdirSync('migrations').filter(name => name.endsWith('.sql')).sort()) {
    if (file.startsWith('0009')) {
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(legacy));
      await store.db.prepare("INSERT INTO api_tokens(id, name, token_hash, token_prefix) VALUES('old','legacy',?,?)")
        .bind(Buffer.from(bytes).toString('hex'), legacy.slice(0, 14)).run();
    }
    await store.client.executeMultiple(readFileSync('migrations/' + file, 'utf8'));
  }
});
afterEach(() => { store.client.close(); vi.unstubAllEnvs(); });

function admin(method: string, body?: unknown, query = '') {
  return manage(new Request('http://localhost/api/admin/tokens' + query, {
    method, headers: { Cookie: 'typos_admin=' + session }, body: JSON.stringify(body),
  }));
}
async function issue(preset: string, extra = {}) {
  const response = await admin('POST', { name: 'Test', ...presets[preset], ...extra });
  expect(response.status).toBe(200);
  return response.json() as Promise<{ id: string; token: string }>;
}
function call(token: string, path: string, method = 'GET', body?: unknown) {
  const request = new Request('http://localhost/api/v1/' + path, {
    method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': typeof body === 'string' ? 'text/markdown' : 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return dispatch(request, { params: Promise.resolve({ segments: path.split('?')[0].split('/') }) });
}

it('keeps token management session-only, redacts secrets and enforces rotation, pause, expiry and deletion', async () => {
  const { id, token } = await issue('reader');
  const headers = { Authorization: 'Bearer ' + token };
  expect((await manage(new Request('http://localhost/api/admin/tokens', { headers }))).status).toBe(401);
  for (const extra of [{ expiresInDays: -1 }, { scopes: ['future'] }, { rateLimit: 0 }]) {
    expect((await admin('POST', { name: 'invalid', ...presets.writer, ...extra })).status).toBe(400);
  }
  const list = await (await admin('GET')).json();
  expect(JSON.stringify(list)).not.toContain(token);
  expect(JSON.stringify(list)).not.toMatch(/hash/i);
  expect((await call(token, 'me')).status).toBe(200);
  await admin('PATCH', { id, isActive: false });
  expect((await call(token, 'me')).status).toBe(401);
  await admin('PATCH', { id, name: 'New', isActive: true, ...presets.analyst });
  expect((await call(token, 'posts')).status).toBe(403);
  const rotated = await (await admin('PATCH', { id, rotate: true })).json();
  expect((await call(token, 'me')).status).toBe(401);
  expect(await (await call(rotated.token, 'me')).json()).toMatchObject({ id, name: 'New', scopes: ['analytics:read'] });
  await store.db.prepare("UPDATE api_tokens SET expires_at = datetime('now','-1 day') WHERE id=?").bind(id).run();
  expect((await call(rotated.token, 'me')).status).toBe(401);
  await admin('PATCH', { id, expiresInDays: 1 });
  expect((await call(rotated.token, 'me')).status).toBe(200);
  await admin('DELETE', { id });
  expect((await call(rotated.token, 'me')).status).toBe(401);
});

it('migrates old keys with explicit-slug upsert and keeps private visibility when omitted', async () => {
  expect(await (await call(legacy, 'me')).json()).toMatchObject({ isLegacy: true, scopes: ['posts:create', 'posts:update', 'posts:publish'] });
  expect((await call(legacy, 'daily')).status).toBe(403);
  expect((await call(legacy, 'posts')).status).toBe(403);
  expect((await call(legacy, 'posts', 'POST', { slug: 'old', content: 'First', date: '2026-01-01', adminOnly: true })).status).toBe(200);
  expect((await call(legacy, 'posts', 'POST', '---\nslug: old\n---\n# Updated')).status).toBe(200);
  expect(await store.db.prepare("SELECT admin_only,title,date FROM posts WHERE slug='old'").first())
    .toEqual({ admin_only: 1, title: 'Updated', date: '2026-01-01' });
  expect((await call(legacy, 'posts', 'POST', { content: 'x', date: '2026-02-30' })).status).toBe(400);
  expect((await call(legacy, 'posts', 'POST', { content: 'x', adminOnly: 'typo' })).status).toBe(400);
});

it('separates public read, own private changes, publishing and deletion, even after a rename', async () => {
  const { token, id } = await issue('writer');
  const second = await issue('writer', { scopes: [...presets.writer.scopes, 'posts:read-private', 'posts:delete'] });
  const manager = await issue('manager');
  const post = { slug: 'draft', content: '# Private' };
  expect((await call(token, 'posts', 'POST', post)).status).toBe(200);
  expect((await call(token, 'posts/draft')).status).toBe(404);
  expect((await call(second.token, 'posts/draft')).status).toBe(404);
  expect((await call(second.token, 'posts/draft', 'DELETE')).status).toBe(404);
  expect((await call(second.token, 'posts', 'POST', post)).status).toBe(403);
  expect((await call(token, 'posts', 'POST', { ...post, adminOnly: false })).status).toBe(403);
  expect(await (await call(manager.token, 'posts/draft')).json()).toMatchObject({ adminOnly: true });
  await saveAdminItem(store.db, 'post', { ...post, filename: 'draft.md', slug: 'renamed', adminOnly: true });
  const rotated = await (await admin('PATCH', { id, rotate: true })).json();
  expect((await call(rotated.token, 'posts/renamed', 'PUT', { content: 'Edited' })).status).toBe(200);
  expect((await call(manager.token, 'posts/renamed', 'PUT', { content: 'Approved', adminOnly: false })).status).toBe(200);
  expect((await call(rotated.token, 'posts/renamed', 'PUT', { content: 'Edited' })).status).toBe(403);
  expect(await (await call(rotated.token, 'posts/renamed')).json()).toMatchObject({ content: 'Approved' });
  expect((await call(manager.token, 'posts/renamed', 'DELETE')).status).toBe(200);
});

it('allows a publisher to create a public post without granting replacement, reads or deletes', async () => {
  const { token } = await issue('publisher');
  const body = { slug: 'news', content: 'Release' };
  expect((await call(token, 'posts', 'POST', body)).status).toBe(200);
  expect((await call(token, 'posts', 'POST', { ...body, content: 'New' })).status).toBe(403);
  expect((await call(token, 'posts/news')).status).toBe(403);
  expect((await call(token, 'posts/news', 'DELETE')).status).toBe(403);
  expect(await store.db.prepare("SELECT content, admin_only FROM posts WHERE slug='news'").first())
    .toEqual({ content: 'Release', admin_only: 0 });
});

it('limits each key separately and stores only write metadata and aggregated usage', async () => {
  const { id, token } = await issue('writer', { rateLimit: 2 });
  const other = await issue('reader');
  await store.db.prepare("INSERT INTO api_events(token_id,operation,status,created_at) VALUES(?,'old',200,datetime('now','-31 days'))")
    .bind(id).run();
  await call(token, 'posts', 'POST', { content: 'private text', slug: 'sample' });
  await call(token, 'daily', 'POST', { content: 'private text' });
  const limited = await call(token, 'me');
  expect(limited.status).toBe(429);
  expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0);
  expect((await call(other.token, 'me')).status).toBe(200);
  const logs = await (await admin('GET', undefined, '?activity=' + id)).json();
  expect(logs.events).toMatchObject([{ status: 403 }, { target: 'sample', status: 200 }]);
  expect(JSON.stringify(logs)).not.toContain('private text');
  expect(JSON.stringify(logs)).not.toContain(token);
  expect(logs.usage).toHaveLength(2);
  expect(await store.db.prepare("SELECT id FROM api_events WHERE operation='old'").first()).toBeNull();
});

it.each(['daily', 'moments'])('handles %s creation, pagination, duplicate IDs, replacements and deletion', async resource => {
  const { token } = await issue('manager');
  const body = { content: 'One', filename: 'entry.md', imageUrl: '/example.jpg' };
  expect((await call(token, resource, 'POST', body)).status).toBe(200);
  expect((await call(token, resource, 'POST', body)).status).toBe(409);
  const path = resource + '/entry.md';
  expect((await call(token, path, 'PUT', { ...body, content: 'Two' })).status).toBe(200);
  expect(await (await call(token, path)).json()).toMatchObject({ content: 'Two' });
  expect(await (await call(token, resource + '?limit=1')).json()).toMatchObject({ limit: 1 });
  expect((await call(token, path, 'DELETE')).status).toBe(200);
  expect((await call(token, path)).status).toBe(404);
});

it('limits comment data, handles replies, cleans up on post delete and shares home and visit services', async () => {
  const { token } = await issue('manager', { scopes });
  await call(token, 'posts', 'POST', { slug: 'public', content: 'Post' });
  await store.db.prepare("INSERT INTO comments(id,slug,nickname,contact,content) VALUES('c','public','A','private','Hi')").run();
  expect(await (await call(token, 'comments/c')).json()).not.toHaveProperty('contact');
  const reply = await (await call(token, 'comments/c', 'POST', { content: 'Thanks' })).json();
  expect(await (await call(token, 'comments/' + reply.id)).json()).toMatchObject({ isAdmin: 1, parentId: 'c' });
  expect((await call(token, 'comments/' + reply.id, 'DELETE')).status).toBe(200);
  expect((await call(token, 'posts/public', 'DELETE')).status).toBe(200);
  expect(await store.db.prepare("SELECT id FROM comments WHERE slug='public'").first()).toBeNull();
  const data = { text: 'RESTING', location: 'Home' };
  expect((await call(token, 'home', 'PUT', { section: 'status', data })).status).toBe(200);
  expect(await (await call(token, 'home')).json()).toMatchObject({ status: data });
  expect(await (await call(token, 'analytics')).json()).toMatchObject({ total: 0 });
});
