'use client';

import { useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Ellipsis } from 'lucide-react';

type WorkspaceProps = {
  immersive: boolean;
  actions: ReactNode;
  tools: ReactNode;
  extra: ReactNode;
  source: ReactNode;
  preview: ReactNode;
  status: string;
  failed: boolean;
  discard: () => void;
};

export function PostWorkspace({ immersive, actions, tools, extra, source, preview, status, failed, discard }: WorkspaceProps) {
  const t = useTranslations('compose');
  const [reading, setReading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [width, setWidth] = useState(50);
  const panes = useRef<HTMLDivElement>(null);
  const changeWidth = (value: number) => setWidth(Math.min(70, Math.max(30, Math.round(value))));
  return (
    <div className={`flex min-h-0 flex-col overflow-hidden bg-neutral-950 ${immersive ? 'fixed inset-0 z-[60]' : 'flex-1 rounded-lg border border-neutral-800'}`}>
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-neutral-800 bg-neutral-900/40 px-2 py-1">
        <div className="flex items-center lg:hidden">
          {(['write', 'preview'] as const).map((item, i) => (
            <button key={item} type="button" aria-pressed={reading === Boolean(i)} onClick={() => setReading(Boolean(i))}
              className="h-10 border-b-2 border-transparent px-1.5 sm:px-2 text-xs text-hud-muted aria-pressed:border-[#d07654] aria-pressed:text-hud-strong">{t(item)}</button>
          ))}
        </div>
        <div className={`order-last flex w-full flex-wrap items-center gap-0.5 lg:order-first lg:w-auto ${reading ? 'hidden lg:flex' : ''}`}>
          {tools}
          <button type="button" aria-label={t('more')} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
            className="ml-auto grid size-9 place-items-center text-hud lg:hidden"><Ellipsis size={18} /></button>
          <div className={`items-center gap-1 lg:flex ${expanded ? 'flex w-full flex-wrap lg:w-auto' : 'hidden'}`}>{extra}</div>
        </div>
        <div className="ml-auto flex items-center sm:gap-1">{actions}</div>
      </div>
      <div ref={panes} style={{ '--source-size': width + '%' } as React.CSSProperties}
        className="grid min-h-0 flex-1 grid-cols-1 grid-rows-1 lg:grid-cols-[var(--source-size)_7px_minmax(0,1fr)]">
        <div className={`min-h-0 min-w-0 flex-col lg:flex ${reading ? 'hidden' : 'flex'}`}>{source}</div>
        <div role="separator" tabIndex={0} aria-label={t('split')} aria-orientation="vertical"
          aria-valuemin={30} aria-valuemax={70} aria-valuenow={width}
          className="hidden touch-none cursor-col-resize select-none bg-hud-line-soft hover:bg-hud-line-strong lg:block"
          onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
          onDoubleClick={() => changeWidth(50)}
          onPointerMove={e => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId) || !panes.current) return;
            const rect = panes.current.getBoundingClientRect();
            changeWidth((e.clientX - rect.left) * 100 / rect.width);
          }}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              changeWidth(width + (e.key === 'ArrowLeft' ? -2 : 2));
            }
          }} />
        <div className={`relative min-h-0 min-w-0 flex-col overflow-hidden bg-background lg:flex ${reading ? 'flex' : 'hidden'}`}>{preview}</div>
      </div>
      {status && <div className="flex items-center justify-between border-t border-neutral-800 px-3 text-xs">
        <span role="status" className={failed ? 'text-red-500' : 'text-hud-muted'}>{status}</span>
        <button className="shrink-0 px-2 py-2 text-hud hover:underline" type="button" onClick={discard}>{t('discard')}</button>
      </div>}
    </div>
  );
}
