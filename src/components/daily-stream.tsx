'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { DailyFragment } from '@/lib/content';
import { ArticleBody } from './article-body';
import { CollectionToolbar, updateCollection } from './collection-toolbar';
import { markdownToPlainText } from '@/lib/editor-actions';

function FragmentBody({ fragment }: { fragment: DailyFragment }) {
  const [html, setHtml] = useState<string | null>();
  useEffect(() => {
    let active = true;
    import('./markdown-renderer').then(({ renderArticle }) => renderArticle(fragment.content))
      .then(result => { if (active) setHtml(result.html); }).catch(() => { if (active) setHtml(null); });
    return () => { active = false; };
  }, [fragment.content]);
  if (html === undefined) return <div aria-busy="true" className="h-14 rounded bg-hud-soft motion-safe:animate-pulse" />;
  return html !== null ? <ArticleBody html={html} daily={fragment.id} /> :
    <div className="whitespace-pre-wrap text-hud [overflow-wrap:anywhere]">{fragment.content}</div>;
}

function Excerpt({ content }: { content: string }) {
  const [text, setText] = useState('');
  useEffect(() => {
    let active = true;
    markdownToPlainText(content).then(value => { if (active) setText(value); })
      .catch(() => { if (active) setText(content); });
    return () => { active = false; };
  }, [content]);
  return <span className="line-clamp-3 text-[13px] leading-relaxed text-hud [overflow-wrap:anywhere]">{text}</span>;
}

export function DailyStream({ fragments }: { fragments: DailyFragment[] }) {
  const t = useTranslations('daily');
  const viewer = useTranslations('imageViewer');
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const grid = params.get('view') === 'grid';
  const selected = fragments.find(f => f.id === params.get('entry'));
  const origin = useRef<{ id: string; top: number } | null>(null);
  const q = query.trim().toLowerCase();
  const filtered = fragments.filter(f => !q || (f.title + ' ' + f.content).toLowerCase().includes(q));

  useEffect(() => {
    if (selected) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.getElementById('back-to-daily')?.focus({ preventScroll: true });
    } else if (origin.current) {
      window.scrollTo({ top: origin.current.top, behavior: 'instant' });
      document.getElementById(origin.current.id)?.focus({ preventScroll: true });
      origin.current = null;
    }
  }, [selected]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      {selected ? (
        <button id="back-to-daily" className="inline-flex h-11 items-center gap-2 text-sm text-hud" onClick={() => {
          if (history.state?.fromDailyGrid) history.back();
          else updateCollection('entry', '');
        }}>
          <ArrowLeft size={16} />{t('back')}
        </button>
      ) : <CollectionToolbar section="daily" query={query} onQuery={value => {
          setQuery(value);
          updateCollection('q', value);
        }} grid={grid} onToggle={() => updateCollection('view', grid ? '' : 'grid')} />}
      {!selected && !filtered.length && <p className="py-20 text-center text-hud-muted">{t(q ? 'noResults' : 'empty')}</p>}
      {grid && !selected ? (
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {filtered.map(f => (
            <button key={f.id} id={'daily-' + f.id} className="content-card group flex min-h-44 min-w-0 flex-col gap-2 p-3.5 text-left"
              onClick={e => {
                origin.current = { id: e.currentTarget.id, top: scrollY };
                const url = new URL(location.href);
                url.searchParams.set('entry', f.id);
                history.pushState({ fromDailyGrid: true }, '', url);
              }}>
              <span className="flex w-full items-center justify-between text-xs tabular-nums text-hud-muted">
                <time>{f.date}</time><ArrowUpRight size={15} className="transition-transform group-hover:-translate-y-0.5" />
              </span>
              {f.title && <strong className="line-clamp-2 text-[15px] leading-snug font-semibold text-hud-strong [overflow-wrap:anywhere]">{f.title}</strong>}
              {f.image ?
                // eslint-disable-next-line @next/next/no-img-element -- External daily image.
                <img loading="lazy" src={f.image} alt={f.title || f.date} className="h-20 w-full rounded object-cover object-top" /> :
                <Excerpt content={f.content} />}
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-6 ml-1.5 space-y-12 border-l border-hud-line pl-5 sm:pl-8">
          {(selected ? [selected] : filtered).map(f => (
            <article key={f.id} className="relative space-y-3">
              <span className="absolute top-2 -left-[25px] size-2 rounded-full bg-hud-muted ring-4 ring-background sm:-left-[37px]" />
              <time className="font-mono text-xs text-hud-muted">{f.date}</time>
              {f.title && <h2 className="text-lg font-semibold text-hud-strong [overflow-wrap:anywhere]">{f.title}</h2>}
              {f.image && <div className="article">
                {/* eslint-disable-next-line @next/next/no-img-element -- External daily image. */}
                <img role="button" tabIndex={0} aria-label={viewer('open') + ' · ' + (f.title || f.date)} src={f.image} alt={f.title || f.date} loading="lazy" className="!m-0 !max-h-96 !rounded-lg" />
              </div>}
              <FragmentBody fragment={f} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

