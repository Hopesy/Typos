import { endpoints } from '@/lib/api/resources';
import { scopes } from '@/lib/api-permissions';
import { APP_VERSION } from '@/lib/app-version';
import type { Endpoint } from '@/lib/api/http';

const string = { type: 'string' };
const bool = { type: 'boolean' };
const int = { type: 'integer' };
const array = (items: object) => ({ type: 'array', items });
const object = (properties: Record<string, object>, required: string[] = []) => ({ type: 'object', properties, required });
const ref = (name: string) => ({ $ref: '#/components/schemas/' + name });
const date = { ...string, format: 'date' };
const entry = { title: string, date, content: string, imageUrl: string, filename: string };
const post = {
  title: string, date, slug: string, category: { oneOf: [string, array(string)] },
  cover: string, description: string, adminOnly: bool,
};
const tool = { id: string, name: string, descriptionZh: string, descriptionEn: string, link: string, icon: string, sortOrder: int, visible: bool };
const book = { id: string, title: string, author: string, cover: string, note: string, link: string, status: { enum: ['reading','finished'] }, sortOrder: int, visible: bool };
const status = object({ text: string, location: string }, ['text', 'location']);
const section = { enum: ['tool', 'book'] };
const sectionUpdate = (name: string, data: object) => object({ section: { const: name }, data }, ['section', 'data']);
const schemas = {
  Post: object({ ...post, content: string }, ['content']),
  Daily: object(entry, ['content']),
  Moment: object(entry, ['imageUrl']),
  Reply: object({ content: { ...string, maxLength: 500 } }, ['content']),
  Home: { oneOf: [
    sectionUpdate('status', status), sectionUpdate('book', object(book, ['title'])),
    sectionUpdate('tool', object(tool, ['name', 'link'])),
    object({ section: { const: 'reorder' }, target: section, ids: array(string) }, ['section', 'target', 'ids']),
  ] },
  RemoveHome: object({ section, id: string }, ['section', 'id']),
  PostSummary: object({ ...post, category: string, updatedAt: string }),
  PostDetail: { allOf: [ref('PostSummary'), object({ content: string })] },
  Entry: object({ id: string, title: string, content: string, date, imageUrl: string, updatedAt: string }),
  Comment: object({ id: string, slug: string, nickname: string, content: string, parentId: { type: ['string', 'null'] }, createdAt: string, isAdmin: int }),
  HomeData: object({ status, tools: array(object(tool)), books: array(object(book)) }),
  Analytics: object({ total: int, views: array(int), browsers: array(int) }),
  Identity: object({ id: string, name: string, tokenPrefix: string, createdAt: string, lastUsedAt: string,
    expiresAt: { type: ['string','null'] }, isLegacy: bool, isActive: bool, rateLimit: int,
    scopes: array({ ...string, enum: scopes }), postRange: { enum: ['own', 'all'] } }),
  Success: object({ success: bool, id: string, slug: string }, ['success']),
  Error: object({ error: string }, ['error']),
};

function output(route: Endpoint) {
  if (route.method !== 'GET') return ref('Success');
  if (route.path === '/me') return ref('Identity');
  if (route.path === '/home') return ref('HomeData');
  if (route.path === '/analytics') return ref('Analytics');
  const item = route.path.startsWith('/posts') ? ref(route.list ? 'PostSummary' : 'PostDetail')
    : route.path.startsWith('/comments') ? ref('Comment') : ref('Entry');
  return route.list ? object({ items: array(item), limit: int, offset: int }) : item;
}

function operation(route: Endpoint) {
  const parameters = [];
  if (route.path.endsWith('/{id}')) parameters.push({ name: 'id', in: 'path', required: true, schema: string,
    description: 'Post slug, daily/moment filename including .md, or comment ID.' });
  if (route.list) {
    parameters.push({ name: 'limit', in: 'query', schema: { ...int, minimum: 1, maximum: 100, default: 20 } },
      { name: 'offset', in: 'query', schema: { ...int, minimum: 0, default: 0 } });
    if (route.path === '/comments') parameters.push({ name: 'slug', in: 'query', schema: string });
  }
  const content = (schema: object) => ({ 'application/json': { schema } });
  const description = route.input === 'Post'
    ? 'Creation requires posts:create. Replacing an existing post requires posts:update. Public writes and visibility changes also require posts:publish. New posts are private without publish access. Omitted visibility is preserved on replacement. PUT uses the path slug.'
    : route.path.startsWith('/posts') ? 'postRange restricts private reads and changes. Public reads require posts:read.'
    : route.operation === 'replyComment' ? 'Reply as the administrator to this comment on a public post.' : undefined;
  return {
    operationId: route.operation, description, parameters, 'x-any-of-scopes': route.anyOf,
    requestBody: route.input ? { required: true, content: {
      ...content(ref(route.input)), ...(route.input === 'Post' ? { 'text/markdown': { schema: string } } : {}),
    } } : undefined,
    responses: {
      200: { description: 'Success', content: content(output(route)) },
      429: { description: 'Minute limit reached', headers: { 'Retry-After': { schema: int } }, content: content(ref('Error')) },
      ...Object.fromEntries(Object.entries({ 400: 'Invalid input', 401: 'Invalid token', 403: 'Insufficient permission',
        404: 'Not found', 409: 'Conflict', 413: 'Body over 1 MiB', 500: 'Request failed', 503: 'Service unavailable' })
        .map(([code, description]) => [code, { description, content: content(ref('Error')) }])),
    },
  };
}

export function GET() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const route of endpoints) {
    (paths[route.path] ??= {})[route.method.toLowerCase()] = operation(route);
  }
  return Response.json({
    openapi: '3.1.0', info: { title: 'Typos API', version: APP_VERSION },
    servers: [{ url: '/api/v1' }], security: [{ bearer: [] }], paths,
    components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } }, schemas },
  });
}
