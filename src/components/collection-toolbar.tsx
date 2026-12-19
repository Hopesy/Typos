'use client';

import { LayoutGrid, List, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function updateCollection(name: string, value: string) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  history.replaceState(null, '', url);
}

const defaultView = { posts: 'grid', daily: 'list' } as const;
type Section = keyof typeof defaultView;

export function collectionView(section: Section, view: string | null) {
  return view === 'list' || view === 'grid' ? view : defaultView[section];
}

export function CollectionSearch({ query, onQuery, section }: {
  query: string;
  onQuery: (value: string) => void;
  section: Section;
}) {
  const t = useTranslations(section);
  return (
    <div className="relative flex-1 group">
      <Search aria-hidden className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-hud-faint pointer-events-none" />
      <input type="text" value={query} onChange={e => onQuery(e.target.value)}
        placeholder={t('searchPlaceholder')} aria-label={t('searchPlaceholder')}
        className="w-full rounded-lg bg-transparent border border-hud-line px-12 py-2.5 text-sm font-mono text-hud-strong placeholder:text-hud-faint outline-none focus:border-hud-line-strong transition-colors" />
      {query && (
        <button type="button" onClick={() => onQuery('')} aria-label={t('clear')}
          className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-mono text-hud-faint hover:text-hud-strong transition-colors">
          [ {t('clear')} ]
        </button>
      )}
    </div>
  );
}

export function ViewToggle({ section, grid }: { section: Section; grid: boolean }) {
  const t = useTranslations(section);
  const nextView = grid ? 'list' : 'grid';
  const label = t(grid ? 'viewTimeline' : 'viewCards');
  const shape = section === 'daily' ? 'h-[42px] w-[42px] rounded-full' : 'h-8 w-8 rounded-sm';
  const Icon = grid ? List : LayoutGrid;
  return (
    <button type="button" onClick={() => updateCollection('view', nextView === defaultView[section] ? '' : nextView)}
      title={label} aria-label={label}
      className={`flex-shrink-0 ${shape} flex items-center justify-center border border-hud-line bg-transparent hover:border-hud-line-strong hover:bg-hud-panel/30 transition-all`}>
      <Icon className="h-4 w-4 text-hud-muted" />
    </button>
  );
}
