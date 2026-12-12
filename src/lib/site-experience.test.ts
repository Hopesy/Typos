import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createTestDatabase } from './test-database';
import { articleHeading, readingMinutes } from './reading';
import { getVisitStats, recordVisit } from './visit-stats';
import { searchPublishedPosts } from './content';

it('matches literal text in public bodies, including mixed case and wildcard characters', async () => {
  const { client, db } = createTestDatabase();
  try {
    await client.execute('CREATE TABLE posts (slug TEXT, content TEXT, admin_only INTEGER)');
    await client.execute("INSERT INTO posts VALUES ('one','Typos 100%',0), ('two','Typos 100%',1), ('three','other',0)");
    expect(await searchPublishedPosts(db, 'typos')).toEqual(['one']);
    expect(await searchPublishedPosts(db, '%')).toEqual(['one']);
  } finally { client.close(); }
});

it('groups real page opens by Shanghai day and separates album views', async () => {
  const { client, db } = createTestDatabase();
  try {
    await client.execute(readFileSync('migrations/0008_visit_stats.sql', 'utf8'));
    const now = Date.parse('2026-12-11T15:59:59Z');
    const day = await recordVisit(db, undefined, true, now);
    await recordVisit(db, day, false, now);
    await recordVisit(db, day, true, now + 1000);
    const stats = await getVisitStats(db, now + 1000);
    expect(stats.total).toBe(3);
    expect(stats.views.slice(-2)).toEqual([2, 1]);
    expect(stats.browsers.slice(-2)).toEqual([1, 1]);
    expect((await client.execute('SELECT SUM(moments) AS count FROM visit_stats')).rows[0].count).toBe(2);
  } finally { client.close(); }
});

it('merges only duplicate opening headings and keeps their old anchor', () => {
  const toc = [{ text: '【实践分享】如何手搓一个RAG', depth: 1, id: 'original' }];
  const html = '<h1 id="original">【实践分享】如何手搓一个RAG</h1><p>text</p>';
  expect(articleHeading('如何手搓一个 RAG', html, toc)).toEqual({ id: 'original', toc: [], html: '<p>text</p>' });
  const child = { text: '资料', depth: 2, id: 'data' };
  expect(articleHeading('如何手搓一个 RAG', html, [...toc, child]).toc).toEqual([{ ...child, depth: 1 }]);
  expect(articleHeading('其他标题', html, toc).html).toBe(html);
  expect(readingMinutes('首页'.repeat(200))).toBe(2);
});
