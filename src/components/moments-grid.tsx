'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { HeicImage } from '@/components/heic-image';
import type { TimelineEntry } from '@/lib/content';

const layouts = [
  { value: '2', label: 'relaxed', columns: 'columns-1 sm:columns-2' },
  { value: '4', label: 'standard', columns: 'columns-2 md:columns-3 xl:columns-4' },
  { value: '6', label: 'compact', columns: 'columns-3 md:columns-4 xl:columns-6' },
] as const;

export function MomentsGrid({ moments }: { moments: TimelineEntry[] }) {
  const params = useSearchParams();
  const t = useTranslations('moments');
  const layout = layouts.find(l => l.value === params.get('cols')) ?? layouts[1];
  const viewer = useTranslations('imageViewer');
  const single = moments.length === 1;
  const columns = single ? 'mx-auto max-w-[min(80vw,54vh)]' :
    moments.length < 4 ? (moments.length === 2 ? 'grid items-center sm:grid-cols-2' : 'grid items-center sm:grid-cols-3') : layout.columns;
  return (
    <section className="mx-auto max-w-[1440px] px-4 py-7 sm:px-8">
      {moments.length > 3 && (
        <div className="mb-5 flex items-center justify-center gap-1">
          {layouts.map(l => <button key={l.value} aria-pressed={layout === l}
            className="min-h-10 rounded-md px-3 text-sm text-hud-muted hover:text-hud-strong aria-pressed:bg-hud-soft aria-pressed:text-hud-strong"
            onClick={() => {
              const url = new URL(location.href);
              url.searchParams.set('cols', l.value);
              history.replaceState(null, '', url);
            }}>{t(l.label)}</button>)}
        </div>
      )}
      {moments.length === 0 && <p className="py-32 text-center text-hud-muted">{t('empty')}</p>}
      <div className={'moments-gallery gap-4 ' + columns}>
        {moments.map((moment, index) => (
          <figure key={moment.date + index} className="@container mb-5 min-w-0 break-inside-avoid">
            {moment.image ?
              <HeicImage role="button" tabIndex={0} aria-label={viewer('open') + ' · ' + (moment.title || moment.date)}
                src={moment.image} alt={moment.title || t('alt')} loading={index < 3 ? 'eager' : 'lazy'}
                className="block h-auto w-full cursor-zoom-in rounded-lg object-contain transition-opacity hover:opacity-90" /> :
              <div className="grid aspect-square place-items-center rounded-lg bg-hud-soft text-sm text-hud-muted">{t('noImage')}</div>}
            <figcaption className="mt-2.5 flex flex-col gap-1 text-sm text-hud-strong @min-[200px]:flex-row @min-[200px]:items-baseline @min-[200px]:justify-between @min-[200px]:gap-3">
              <span className="min-w-0 [overflow-wrap:anywhere] empty:hidden">{moment.title}</span>
              <time className="shrink-0 text-xs tabular-nums text-hud-muted">{moment.date}</time>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
