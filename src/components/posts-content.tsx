'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowUpRight, CalendarDays, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import type { PostListItem } from '@/lib/content';
import { rememberArchive, restoreArchive } from './archive-link';
import { CollectionToolbar, updateCollection as update } from './collection-toolbar';

function useBodyMatches(term: string) {
  const [result, setResult] = useState<{ term: string; slugs: Set<string>; error: boolean }>();
  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/posts/search?q=' + encodeURIComponent(term), { signal: controller.signal });
        if (!res.ok) throw new Error();
        const matches: string[] = await res.json();
        if (!controller.signal.aborted) setResult({ term, slugs: new Set(matches), error: false });
      } catch {
        if (!controller.signal.aborted) setResult({ term, slugs: new Set(), error: true });
      }
    }, 260);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [term]);
  return term && result?.term === term ? result : null;
}

function Cover({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Article covers use arbitrary external hosts.
    <img src={src} alt="" loading="lazy" onError={() => setFailed(true)}
      className="aspect-[2/1] w-full object-cover" />
  );
}

export function PostsContent({ initialPosts }: { initialPosts: PostListItem[] }) {
  const t = useTranslations('posts');
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const category = params.get('category') || '';
  const grid = params.get('view') === 'grid';
  const byYear = params.get('order') === 'year';
  const term = query.trim().toLowerCase();
  const matches = useBodyMatches(term);
  const pending = !!term && !matches;
  const posts = useMemo(() => initialPosts.map(post => ({
    ...post, tags: Array.from(new Set(post.category.split(',').map(s => s.trim()).filter(Boolean))),
    summary: post.description.trim() === post.title.trim() ? '' : post.description.trim(),
  })), [initialPosts]);
  const counts = new Map([['', posts.length]]);
  for (const { tags } of posts) for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const filtered = posts.filter(p => (!counts.has(category) || !category || p.tags.includes(category)) &&
    (!term || p.title.toLowerCase().includes(term) || p.summary.toLowerCase().includes(term) || matches?.slugs.has(p.slug)));
  const groups = new Map<string, typeof posts>();
  if (byYear) filtered.sort((a, b) => b.date.localeCompare(a.date));
  for (const post of filtered) {
    const year = byYear ? post.date.slice(0, 4) : '';
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year)!.push(post);
  }

  useEffect(() => {
    if (!pending) restoreArchive();
  }, [pending]);

  return (
    <div>
      <CollectionToolbar section="posts" query={query} onQuery={q => {
        const value = q.slice(0, 160);
        setQuery(value);
        update('q', value);
      }} grid={grid} onToggle={() => update('view', grid ? '' : 'grid')} />
      <div className="mt-3 flex items-start gap-2 border-b border-hud-line">
        <div className="flex min-w-0 flex-1 flex-wrap gap-x-4">
          {Array.from(counts, ([tag, count]) => (
            <button key={tag} onClick={() => update('category', tag)} aria-pressed={(counts.has(category) ? category : '') === tag}
              className="min-h-11 max-w-full break-words border-b-2 border-transparent text-sm text-hud-muted hover:text-hud-strong aria-pressed:border-[#cf7858] aria-pressed:font-semibold aria-pressed:text-hud-strong">
              {tag || t('all')} <span className="text-xs font-normal tabular-nums text-hud-muted">{count}</span>
            </button>
          ))}
        </div>
        <button className="grid size-11 shrink-0 place-items-center rounded-md text-hud-muted hover:bg-hud-soft aria-pressed:text-hud-link"
          aria-label={t(byYear ? 'recent' : 'year')} title={t(byYear ? 'recent' : 'year')} aria-pressed={byYear}
          onClick={() => update('order', byYear ? '' : 'year')}><CalendarDays size={17} /></button>
      </div>
      {term && <p role="status" className="mt-4 text-xs text-hud-muted">
        {pending ? t('searching') : matches?.error ? t('limited') : t('results', { count: filtered.length })}
      </p>}
      {!pending && !filtered.length && <p className="py-20 text-center text-hud-muted">{t(term ? 'noResults' : 'empty')}</p>}
      {Array.from(groups, ([year, items]) => (
        <section className="mt-5" key={year}>
          {year && <h2 className="my-4 font-mono text-lg font-semibold text-hud-strong">{year}</h2>}
          <div className={grid ? 'grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3' : 'space-y-3'}>
            {items.map(post => (
              <Link key={post.slug} href={'/posts/' + encodeURIComponent(post.slug)} prefetch={false}
                onNavigate={() => rememberArchive(post.slug)}
                className="content-card group flex min-w-0 flex-col">
                {grid && post.cover && <Cover src={post.cover} />}
                <div className={grid ? 'flex min-h-34 flex-1 flex-col p-3.5 sm:p-4' : 'flex flex-col gap-2 p-4 sm:px-5'}>
                  <div className="flex items-start gap-2 text-xs text-hud-muted">
                    <span className="min-w-0 flex-1 truncate">{post.tags.join(' · ') || t('all')}</span>
                    {!grid && <time dateTime={post.date} className="tabular-nums">{post.date}</time>}
                    {grid ? <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5" /> : <ChevronRight size={15} />}
                  </div>
                  <h3 className={'font-semibold text-hud-strong [overflow-wrap:anywhere] ' +
                    (grid ? 'my-2 line-clamp-2 text-[15px] leading-snug text-balance sm:text-base' : 'text-[17px]')}>{post.title}</h3>
                  {grid ? <time className="mt-auto text-xs tabular-nums text-hud-muted" dateTime={post.date}>{post.date}</time> :
                    post.summary && <p className="line-clamp-2 text-sm leading-relaxed text-hud-muted [overflow-wrap:anywhere]">{post.summary}</p>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
