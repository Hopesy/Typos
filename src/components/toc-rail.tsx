'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, ListTree, ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslations } from 'next-intl';

type TocItem = {
  depth: number;
  text: string;
  id: string;
};

type TocRailProps = {
  toc: TocItem[];
  // 传入 true 时目录嵌入预览窗格（配合 containerRef），否则跟随 window（文章页）。
  embedded?: boolean;
  containerRef?: React.RefObject<HTMLElement | null>;
  // 默认隐藏，鼠标移到页面侧边才展开（带背景面板）。
  revealOnHover?: boolean;
};

function findHeading(items: TocItem[], id: string, root: HTMLElement | Document) {
  if (root instanceof Document) return root.getElementById(id);
  return root.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`);
}

function resolveActiveId(items: TocItem[], container: HTMLElement | null) {
  const viewportTop = container ? container.getBoundingClientRect().top : 0;
  const viewportHeight = container ? container.clientHeight : window.innerHeight;
  const trigger = viewportTop + Math.min(viewportHeight * 0.28, 220);
  const root: HTMLElement | Document = container ?? document;

  for (let index = items.length - 1; index >= 0; index -= 1) {
    const element = findHeading(items, items[index].id, root);
    if (!element) continue;
    if (element.getBoundingClientRect().top <= trigger) {
      return items[index].id;
    }
  }

  return items[0]?.id ?? null;
}

function buildVisibleSet(items: TocItem[], activeId: string | null) {
  if (!activeId) return new Set<string>();

  const activeIndex = items.findIndex((item) => item.id === activeId);
  if (activeIndex < 0) return new Set<string>();

  const visible = new Set<string>();
  visible.add(activeId);

  let threshold = items[activeIndex].depth;
  for (let index = activeIndex - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item.depth < threshold) {
      visible.add(item.id);
      threshold = item.depth;
    }
    if (threshold <= 1) break;
  }

  return visible;
}

export default function TocRail({ toc, embedded = false, containerRef, revealOnHover = false }: TocRailProps) {
  const t = useTranslations('aria');
  const posts = useTranslations('posts');
  const menu = useRef<HTMLDetailsElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // 嵌入预览时跟随容器滚动；否则跟随 window。
    const scroller: HTMLElement | Window = containerRef?.current ?? window;
    const container = containerRef?.current ?? null;

    const update = () => {
      setActiveId(resolveActiveId(toc, container));

      if (embedded) {
        // 悬停模式下显隐由 hovered 控制，不强制展开。
        if (!revealOnHover) setIsRevealed(true);
        return;
      }
      const body = document.querySelector('.reading-page .article');
      if (body && progress.current) {
        const end = body.getBoundingClientRect().bottom + window.scrollY - window.innerHeight;
        const ratio = Math.min(1, window.scrollY / Math.max(end, 1));
        progress.current.style.transform = 'scaleX(' + ratio + ')';
      }
      const titleBlock = document.querySelector('[data-post-title-block]');
      setIsRevealed(titleBlock ? titleBlock.getBoundingClientRect().bottom <= 0 : window.scrollY > 0);
    };

    update();
    const body = !embedded && document.querySelector('.reading-page .article');
    const observer = new ResizeObserver(update);
    if (body) observer.observe(body);

    let ticking = false;
    const onScrollOrResize = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        update();
        ticking = false;
      });
    };

    scroller.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('hashchange', onScrollOrResize);

    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('hashchange', onScrollOrResize);
    };
  }, [toc, containerRef, embedded, revealOnHover]);

  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return;

    const updateHints = () => {
      const overflow = listEl.scrollHeight > listEl.clientHeight + 1;
      if (!overflow) {
        setCanScrollUp(false);
        setCanScrollDown(false);
        return;
      }

      const top = listEl.scrollTop;
      const maxTop = listEl.scrollHeight - listEl.clientHeight;
      setCanScrollUp(top > 2);
      setCanScrollDown(top < maxTop - 2);
    };

    updateHints();

    const onScroll = () => updateHints();
    listEl.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    const observer = new ResizeObserver(() => updateHints());
    observer.observe(listEl);

    return () => {
      listEl.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      observer.disconnect();
    };
  }, [toc]);

  const visibleSet = useMemo(() => buildVisibleSet(toc, activeId), [toc, activeId]);

  useEffect(() => {
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (!menu.current?.open) return;
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    if (embedded) return;
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [embedded]);

  if (embedded && !toc.length) return null;

  // 嵌入预览：在容器内滚动到标题，而非触发 window 级 hash 跳转。
  const handleClick = (event: React.MouseEvent, id: string) => {
    const container = containerRef?.current;
    if (!container) return;
    event.preventDefault();
    const target = container.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`);
    if (!target) return;
    const top = target.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - 12;
    container.scrollTo({ top, behavior: 'smooth' });
  };

  const showRail = revealOnHover ? hovered : isRevealed;

  const railBody = (
    <>
      {canScrollUp ? (
        <div className="toc-scroll-hint toc-scroll-hint-top" aria-hidden>
          <ChevronUp className="h-3.5 w-3.5 text-hud-faint" />
        </div>
      ) : null}
      <div ref={listRef} className="toc-ticks">
        {toc.map((item, index) => {
          const isActive = item.id === activeId;
          const isVisible = visibleSet.has(item.id);
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={(event) => handleClick(event, item.id)}
              className={`toc-tick ${isActive ? 'is-active' : ''} ${isVisible ? 'is-visible' : ''}`}
              data-depth={item.depth}
              aria-label={`${index + 1}. ${item.text}`}
            >
              <span className="toc-line" />
              <span className="toc-label">{item.text}</span>
            </a>
          );
        })}
      </div>
      {canScrollDown ? (
        <div className="toc-scroll-hint toc-scroll-hint-bottom" aria-hidden>
          <ChevronDown className="h-3.5 w-3.5 text-hud-faint" />
        </div>
      ) : null}
    </>
  );

  // 悬停模式：默认隐藏，外层热区检测鼠标进入页面侧边后展开带背景的面板。
  if (revealOnHover) {
    return (
      <div
        className={`toc-hover-region hidden xl:flex ${showRail ? 'is-open' : ''}`}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <nav
          className={`toc-rail toc-rail-embedded toc-rail-hover ${showRail ? 'is-revealed' : ''}`}
          aria-label={t('toc')}
        >
          {railBody}
        </nav>
      </div>
    );
  }

  const current = Math.max(0, toc.findIndex(item => item.id === activeId));
  return (
    <>
      {!embedded && <>
        <div ref={progress} aria-hidden className="reading-progress" />
        {isRevealed && <button type="button" title={posts('top')} aria-label={posts('top')}
          className={`fixed grid size-11 place-items-center text-hud ${toc.length ? 'top-[var(--bar-height)] right-2 z-[41] xl:top-auto xl:right-4' : 'right-4'} bottom-5 rounded-lg bg-card shadow-sm`}
          onClick={() => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}>
          <ArrowUp size={17} />
        </button>}
        {toc.length > 0 && <details ref={menu} className="compact-toc xl:hidden" hidden={!isRevealed}>
          <summary className="mx-auto flex h-11 max-w-3xl cursor-pointer items-center gap-3 pr-14 pl-5 text-sm text-hud-strong">
            <ListTree size={16} className="shrink-0" />
            <span className="flex-1 truncate">{toc[current].text}</span>
            <span className="font-mono text-xs text-hud-muted">{current + 1} / {toc.length}</span><ChevronDown size={14} />
          </summary>
          <nav aria-label={t('toc')} className="mx-auto max-h-[54dvh] max-w-3xl overflow-auto overscroll-contain pb-2">
            {toc.map(item => <a href={'#' + encodeURIComponent(item.id)} key={item.id}
              aria-current={activeId === item.id ? 'location' : undefined}
              className="block py-3 pr-5 text-sm text-hud hover:bg-hud-soft aria-[current]:bg-hud-soft aria-[current]:font-semibold"
              style={{ paddingLeft: 20 + (item.depth - 1) * 16 }}
              onClick={() => { if (menu.current) menu.current.open = false; }}>{item.text}</a>)}
          </nav>
        </details>}
      </>}
      {toc.length > 0 && <nav
      className={`toc-rail hidden ${embedded ? 'xl:flex toc-rail-embedded' : 'xl:flex'} ${isRevealed ? 'is-revealed' : ''}`}
      aria-label={t('toc')}
    >
      {railBody}
    </nav>}
    </>
  );
}
