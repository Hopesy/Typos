'use client';

import { LayoutGrid, List, Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function updateCollection(name: string, value: string) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  history.replaceState(null, '', url);
}

type ToolbarProps = {
  query: string;
  onQuery: (query: string) => void;
  grid: boolean;
  onToggle: () => void;
  section: 'posts' | 'daily';
};

export function CollectionToolbar({ query, onQuery, grid, onToggle, section }: ToolbarProps) {
  const t = useTranslations(section);
  const view = grid ? t('viewTimeline') : t('viewCards');
  return (
    <div className="flex gap-2.5">
      <div className="relative flex-1">
        <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-hud-muted" />
        <input type="search" value={query} onChange={e => onQuery(e.target.value)}
          placeholder={t('searchPlaceholder')} aria-label={t('searchPlaceholder')}
          className="h-11 w-full rounded-lg border border-hud-line bg-hud-panel pl-10 pr-11 text-base text-hud-strong outline-none placeholder:text-hud-muted focus:border-hud-muted sm:text-sm [&::-webkit-search-cancel-button]:hidden" />
        {query && <button type="button" onClick={() => onQuery('')} aria-label={t('clear')}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-hud-muted hover:text-hud-strong"><X size={16} /></button>}
      </div>
      <button type="button" title={view} aria-label={view} onClick={onToggle}
        className="grid size-11 place-items-center rounded-lg border border-hud-line bg-hud-panel text-hud hover:border-hud-line-strong hover:text-hud-strong">
        {grid ? <List size={18} /> : <LayoutGrid size={18} />}
      </button>
    </div>
  );
}
