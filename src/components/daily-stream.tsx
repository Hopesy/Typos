'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CollectionSearch, ViewToggle, collectionView, updateCollection } from './collection-toolbar';
import { ArticleBody } from './article-body';
import { useTranslations } from 'next-intl';
import type { DailyFragment } from '@/lib/content';

// 单条碎片正文：在浏览器内复用文章页同一套渲染管线（renderArticle），
// CPU 花在本机而非 Worker，规避 Cloudflare Free 套餐 1102（见 docs/design/rendering.md）。
function FragmentBody({ content, daily, className = '' }: { content: string; daily?: string; className?: string }) {
  const [html, setHtml] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { renderArticle } = await import('@/components/markdown-renderer');
        const { html: rendered } = await renderArticle(content);
        if (!cancelled) setHtml(rendered);
      } catch {
        // 渲染失败时回退为纯文本，避免空白。
        if (!cancelled) setHtml('');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [content]);

  if (!html) {
    return <div className={`whitespace-pre-wrap text-hud-muted ${className}`}>{content}</div>;
  }
  return daily ? <ArticleBody daily={daily} html={html} className={className} /> :
    <div className={`article ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function DailyStream({ fragments }: { fragments: DailyFragment[] }) {
  const t = useTranslations('daily');
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const grid = collectionView('daily', params.get('view')) === 'grid';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return fragments;
    return fragments.filter(
      (f) => f.title.toLowerCase().includes(q) || f.content.toLowerCase().includes(q)
    );
  }, [fragments, query]);

  return (
    <div className="container mx-auto px-6 py-8 space-y-10 max-w-3xl">
      <div className="flex items-center gap-3">
        <CollectionSearch section="daily" query={query} onQuery={value => {
          setQuery(value);
          updateCollection('q', value);
        }} />
        <ViewToggle section="daily" grid={grid} />
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-20 border border-dashed border-hud-line-soft">
          <span className="font-mono text-[11px] text-hud-faint uppercase tracking-[0.22em]">
            {query ? t('noResults') : t('empty')}
          </span>
        </div>
      ) : !grid ? (
        <TimelineView fragments={filtered} t={t} />
      ) : (
        <CardsView fragments={filtered} />
      )}
    </div>
  );
}

type ViewProps = {
  fragments: DailyFragment[];
  t: ReturnType<typeof useTranslations>;
};

// 时间线视图：沿用终端风格，每条碎片独立成项（含独立日期/状态标签）。
function TimelineView({ fragments, t }: ViewProps) {
  return (
    <div className="relative space-y-16">
      <div className="absolute left-[7px] top-2 bottom-0 w-px border-l border-dashed border-hud-line pointer-events-none" />

      {fragments.map((f) => (
        <article key={f.id} className="relative group mb-[24px]">
          <div className="flex items-center gap-4 text-[15px] font-mono mb-4 relative z-10">
            <div className="w-[15px] h-[15px] rounded-full bg-background border border-hud-line-strong flex items-center justify-center">
              <span className="text-[10px] text-hud-muted">➜</span>
            </div>
            <span className="text-hud-muted group-hover:text-hud-strong transition-colors uppercase tracking-[0.18em] text-[11px]">
              {t('logPrefix')} · {f.date}
            </span>
          </div>

          <div className="pl-10 space-y-5">
            {f.image && (
              <div className="relative inline-block scanline-effect group/image">
                {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary remote URLs without known dimensions. */}
                <img
                  src={f.image}
                  alt={f.title || f.date}
                  className="max-h-96 w-auto object-contain border border-hud-line opacity-80 group-hover/image:opacity-100 transition-opacity duration-700 rounded-[2px]"
                />
                <div className="absolute top-0 left-0 w-2 h-2 border-t border-l border-hud-muted" />
                <div className="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-hud-muted" />
                <div className="absolute top-2 right-2 font-mono text-[10px] text-white/30 px-1.5 py-0.5 bg-black/40">
                  {t('captureTag')}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {f.title && (
                <div className="text-[15px] font-bold text-hud-strong font-mono uppercase tracking-tight">
                  {f.title}
                </div>
              )}
              <FragmentBody content={f.content} daily={f.id} className="text-[15px] leading-7 font-sans sm:text-base sm:leading-8" />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[10px] uppercase tracking-[0.16em] text-hud-faint group-hover:text-hud-muted transition-colors">
              <span>[ {t('status')} ]</span>
              <span>[ {f.date} ]</span>
              <span>[ {t('source')} ]</span>
            </div>
          </div>
        </article>
      ))}

      <div className="relative group mb-[24px]">
        <div className="flex items-center gap-4 text-[10px] font-mono relative z-10">
          <div className="w-[15px] h-[15px] rounded-full bg-background border border-hud-line-strong flex items-center justify-center">
            <span className="text-[10px] text-hud-muted">➜</span>
          </div>
          <div className="flex gap-1 items-center">
            <span className="text-hud-dim tracking-[0.18em] uppercase">{t('systemIdle')}</span>
            <span className="w-2 h-4 bg-hud-muted cursor-blink ml-1" />
          </div>
        </div>
      </div>
    </div>
  );
}

// 卡片流视图：知识碎片墙（类 flomo），密集小卡，每条碎片独立成卡。
function CardsView({ fragments }: { fragments: DailyFragment[] }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {fragments.map((f) => (
        <article
          key={f.id}
          className="flex flex-col h-32 rounded-sm border border-hud-line-soft bg-transparent hover:bg-hud-panel/40 transition-colors duration-500 overflow-hidden"
        >
          {f.image && (
            <div className="relative w-full aspect-square overflow-hidden bg-hud-panel/10">
              {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary remote URLs without known dimensions. */}
              <img src={f.image} alt={f.title || f.date} className="w-full h-full object-cover opacity-70 hover:opacity-90 transition-opacity duration-500" />
            </div>
          )}
          <div className="flex flex-1 flex-col gap-1.5 p-2.5">
            <div className="font-mono text-[8px] uppercase tracking-[0.14em] text-hud-faint">
              {f.date}
            </div>
            {f.title && (
              <div className="text-[10px] font-bold text-hud-strong font-mono uppercase tracking-tight line-clamp-1">
                {f.title}
              </div>
            )}
            <FragmentBody content={f.content} className="text-[11px] leading-5 font-sans line-clamp-5" />
          </div>
        </article>
      ))}
    </div>
  );
}

