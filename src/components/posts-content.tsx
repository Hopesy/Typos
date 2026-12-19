'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import type { PostListItem } from '@/lib/content';
import { rememberArchive, useRestoreArchive } from './archive-link';
import { CollectionSearch, ViewToggle, collectionView, updateCollection } from './collection-toolbar';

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

export function PostsContent({ initialPosts }: { initialPosts: PostListItem[] }) {
  const t = useTranslations('posts');
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const category = params.get('category') || '';
  const grid = collectionView('posts', params.get('view')) === 'grid';
  const term = query.trim().toLowerCase();
  const matches = useBodyMatches(term);
  const pending = !!term && !matches;
  const posts = useMemo(() => initialPosts.map(post => ({
    ...post, tags: Array.from(new Set(post.category.split(',').map(s => s.trim()).filter(Boolean))),
  })), [initialPosts]);
  const counts = new Map([['', posts.length]]);
  for (const { tags } of posts) for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const filtered = posts.filter(p => (!counts.has(category) || !category || p.tags.includes(category)) &&
    (!term || p.title.toLowerCase().includes(term) || p.description.toLowerCase().includes(term) || matches?.slugs.has(p.slug)));

  useRestoreArchive(pending);

  return (
    <div>
      <section className="mx-auto max-w-3xl">
        <CollectionSearch section="posts" query={query} onQuery={q => {
          const value = q.slice(0, 160);
          setQuery(value);
          updateCollection('q', value);
        }} />
      </section>
      <section className="mt-5">
        <div className="flex items-center justify-center gap-6 px-4">
          <ViewToggle section="posts" grid={grid} />
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-3">
            {Array.from(counts, ([tag, count]) => (
              <button key={tag} onClick={() => updateCollection('category', tag)}
                aria-pressed={(counts.has(category) ? category : '') === tag}
                className="relative transition-all duration-300 hover:text-hud-strong cursor-pointer font-mono text-[13px] uppercase tracking-[0.18em] text-hud-muted aria-pressed:text-hud-strong">
                <span className="relative z-10">
                  {tag || t('all')}
                  <span className="ml-1 text-[10px] text-hud-faint">({count})</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
      {pending && <span role="status" className="sr-only">{t('searching')}</span>}
      {matches?.error && <p role="status" className="mt-4 text-center text-xs text-hud-muted">{t('limited')}</p>}
      <section className="mx-auto max-w-3xl mt-8">
        {!grid ? (
          /* List View */
          <div className="divide-y divide-hud-line border-y border-hud-line empty:border-0">
            {filtered.map(post => {
              const description = post.description.trim();
              return (
                <Link key={post.slug} prefetch={false} onNavigate={() => rememberArchive(post.slug)}
                  href={`/posts/${encodeURIComponent(post.slug.trim())}`}
                  className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 px-1 py-4 transition-colors hover:bg-hud-panel md:grid-cols-[minmax(0,1fr)_fit-content(32%)_auto] md:gap-x-6">
                  <h2 className="col-span-2 text-base font-semibold leading-relaxed text-hud-strong wrap-anywhere md:col-span-1">
                    {post.title}
                  </h2>
                  {description && description !== post.title.trim() && (
                    <p className="col-span-2 mt-1 line-clamp-2 text-[13px] leading-relaxed text-hud-muted wrap-anywhere md:row-start-2 md:line-clamp-1">
                      {description}
                    </p>
                  )}
                  <time dateTime={post.date} className="mt-1.5 font-mono text-[11px] text-hud-muted md:col-start-3 md:row-start-1 md:mt-0 md:text-xs">
                    {post.date}
                  </time>
                  <div className="mt-1.5 flex min-w-0 flex-wrap justify-end gap-x-2.5 gap-y-1 text-right text-[11px] text-hud-muted md:col-start-2 md:row-start-1 md:mt-0">
                    {post.tags.map(tag => (
                      <span key={tag} className="max-w-full truncate">{tag}</span>
                    ))}
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          /* Grid View */
          <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((post) => (
              <Link key={post.slug} prefetch={false} onNavigate={() => rememberArchive(post.slug)} href={`/posts/${encodeURIComponent(post.slug.trim())}`} className="block group">
                <div className="rounded-sm border border-hud-line-soft bg-transparent hover:bg-hud-panel transition-all duration-500 overflow-hidden p-1">
                  {/* Cover Image (or placeholder) with Hover Overlay */}
                  <div className="relative w-full aspect-[2/1] overflow-hidden bg-hud-panel/10">
                    {post.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element -- post covers accept arbitrary remote URLs that cannot be enumerated in next/image remotePatterns.
                      <img
                        src={post.cover}
                        alt={post.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity duration-300"
                      />
                    ) : (
                      /* Placeholder when no cover */
                      <div className="flex h-full w-full items-center justify-center bg-[repeating-linear-gradient(45deg,transparent,transparent_6px,var(--hud-line-soft)_6px,var(--hud-line-soft)_7px)] opacity-40 group-hover:opacity-60 transition-opacity duration-500">
                        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-hud-faint">
                          NO_SIGNAL
                        </span>
                      </div>
                    )}
                    {post.description && (
                      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 via-black/70 via-70% to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 px-2.5 pb-1.5 pt-4">
                        <p className={`text-white text-[11px] leading-snug ${post.cover ? 'line-clamp-2' : 'line-clamp-3'}`}>
                          {post.description}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 border-t border-hud-line-soft px-2 py-1.5 sm:flex">
                    {post.tags[0] && (
                      <span className="max-w-full justify-self-start truncate sm:shrink-0 px-1 py-0.5 border border-hud-line-soft text-hud-dim uppercase tracking-wider group-hover:text-hud-muted transition-colors text-[9px] font-mono">
                        {post.tags[0]}
                      </span>
                    )}
                    <span className="order-first col-span-2 sm:order-none text-hud-strong text-[11px] truncate flex-1 font-medium">{post.title}</span>
                    <span className="col-start-2 text-hud-faint flex-shrink-0 text-[9px] font-mono">{post.date}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
        {!pending && filtered.length === 0 && (
          <div className="text-center py-20 border border-dashed border-hud-line-soft">
            <span className="font-mono text-[11px] text-hud-faint uppercase tracking-[0.22em]">
              {query ? t('noResults') : 'NO_MODULES_DETECTED'}
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
