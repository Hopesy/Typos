import { ApiError, check, dateValue, found, imageValue, page, readJson, type Context, type Endpoint } from './http';

export function entries(table: 'daily' | 'moments'): Endpoint[] {
  const daily = table === 'daily';
  const name = daily ? 'Daily' : 'Moment';
  const path = '/' + table;
  const detail = path + '/{id}';
  const columns = 'filename AS id, title, date, content, image_url AS imageUrl, updated_at AS updatedAt';

  async function read({ db, id, request }: Context) {
    if (id) return found(await db.prepare(`SELECT ${columns} FROM ${table} WHERE filename = ?`).bind(id).first());
    const { limit, offset } = page(request);
    const { results } = await db.prepare(`SELECT ${columns} FROM ${table}
      ORDER BY ${daily ? 'created_at' : 'date'} DESC, filename DESC LIMIT ? OFFSET ?`).bind(limit, offset).all();
    return { items: results, limit, offset };
  }

  async function write(context: Context) {
    const { db, id, request } = context;
    const { title = '', content = '', imageUrl, date, filename } = await readJson(request);
    check((date === undefined || typeof date === 'string') && typeof title === 'string' && title.length <= 300 && typeof content === 'string');
    const image = imageValue(imageUrl);
    check(daily ? content.trim() : image, daily ? 'CONTENT_REQUIRED' : 'IMAGE_REQUIRED');
    const key = id || (filename ?? `${daily ? 'daily' : 'moment'}_${crypto.randomUUID()}.md`);
    check(typeof key === 'string' && (id || /^[\w-]{1,180}\.md$/.test(key)), 'INVALID_FILENAME');
    context.target = key;
    const fields = [title, date === undefined ? null : dateValue(date), content, image, key];
    if (id) {
      found(await db.prepare(`UPDATE ${table} SET title=?, date=COALESCE(?, date), content=?, image_url=?, updated_at=datetime('now')
        WHERE filename=? RETURNING filename`).bind(...fields).first());
    } else {
      const created = await db.prepare(`INSERT INTO ${table} (title, date, content, image_url, filename)
        VALUES (?, COALESCE(?, date('now')), ?, ?, ?) ON CONFLICT(filename) DO NOTHING RETURNING filename`).bind(...fields).first();
      if (!created) throw new ApiError(409, 'FILENAME_EXISTS');
    }
    return { success: true, id: key };
  }

  async function remove(context: Context) {
    context.target = context.id;
    found(await context.db.prepare(`DELETE FROM ${table} WHERE filename = ? RETURNING filename`).bind(context.id).first());
    return { success: true };
  }

  return [
    { method: 'GET', path, operation: daily ? 'listDaily' : 'listMoments', list: true, anyOf: [`${table}:read`], run: read },
    { method: 'GET', path: detail, operation: 'get' + name, anyOf: [`${table}:read`], run: read },
    { method: 'POST', path, operation: 'create' + name, input: name, anyOf: [`${table}:create`], run: write },
    { method: 'PUT', path: detail, operation: 'update' + name, input: name, anyOf: [`${table}:update`], run: write },
    { method: 'DELETE', path: detail, operation: 'delete' + name, anyOf: [`${table}:delete`], run: remove },
  ];
}
