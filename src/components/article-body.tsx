'use client';

import { memo, useEffect, useRef, type RefObject } from 'react';
import { useTranslations } from 'next-intl';
import { bookmarkUrl, type Bookmark } from '@/lib/bookmark';

type Source = { post?: string; daily?: string };
type ArticleProps = Source & {
  html: string;
  className?: string;
  ref?: RefObject<HTMLDivElement | null>;
};

// 编辑时相同网址会随每次 Markdown 更新重复出现，共用请求和结果。
const previews = new Map<string, { until: number; request: Promise<Bookmark> }>();

function preview(url: string, source: Source): Promise<Bookmark> {
  const key = JSON.stringify({ url, ...source });
  const previous = previews.get(key);
  if (previous && previous.until > Date.now()) return previous.request;
  const pending = fetch('/api/bookmark', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: key,
  }).then(response => response.ok ? response.json() as Promise<Bookmark> : {}).catch(() => ({}));
  if (previews.size >= 128) previews.delete(previews.keys().next().value!);
  previews.set(key, { until: Date.now() + 60_000, request: pending });
  return pending;
}

function span(name: string, text?: string) {
  const node = document.createElement('span');
  node.className = 'bookmark-' + name;
  if (text) node.textContent = text;
  return node;
}

function picture(name: string, src: string) {
  const image = new Image();
  image.className = 'bookmark-' + name;
  image.alt = '';
  image.loading = 'lazy';
  image.referrerPolicy = 'no-referrer';
  image.onerror = () => image.remove();
  image.src = src;
  return image;
}

function prepareBookmark(link: HTMLAnchorElement, source: Source) {
  const raw = link.textContent?.trim();
  if (!raw || link.hasAttribute('title') || link.childElementCount || link.parentElement?.textContent?.trim() !== raw) return;
  const url = bookmarkUrl(raw);
  if (!url || url.href !== link.href) return;

  const copy = span('copy');
  const title = span('title', url.hostname);
  const origin = span('origin');
  origin.append(span('url', raw));
  copy.append(title, origin);
  link.classList.add('article-bookmark');
  link.title = raw;
  link.replaceChildren(copy);

  return async () => {
    const data = await preview(raw, source);
    if (!copy.isConnected) return;
    if (data.title) title.textContent = data.title;
    if (data.description && data.description !== data.title) origin.before(span('description', data.description));
    if (data.icon) origin.prepend(picture('icon', data.icon));
    if (data.image) link.append(picture('image', data.image));
  };
}

// 直接增强已清洗的正文和旧缓存中的普通链接，保留原始 href、复制和新窗口行为。
export const ArticleBody = memo(function ArticleBody({ html, className, post, daily, ref }: ArticleProps) {
  const viewer = useTranslations('imageViewer');
  const localRef = useRef<HTMLDivElement>(null);
  const container = ref ?? localRef;
  useEffect(() => {
    const root = container.current;
    if (!root) return;
    for (const image of root.querySelectorAll('img')) {
      image.tabIndex = 0;
      image.setAttribute('role', 'button');
      image.setAttribute('aria-label', image.alt ? viewer('open') + ' · ' + image.alt : viewer('open'));
    }
    const cards = new Map<Element, () => Promise<void>>();
    for (const link of root.querySelectorAll<HTMLAnchorElement>(':scope > p > a[href]:only-child')) {
      const load = prepareBookmark(link, { post, daily });
      if (load) cards.set(link, load);
    }
    if (!cards.size) return;
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        void cards.get(target)?.();
      }
    }, { rootMargin: '240px' });
    cards.forEach((_, link) => observer.observe(link));
    return () => {
      observer.disconnect();
      for (const link of cards.keys()) {
        link.textContent = link.getAttribute('title');
        link.classList.remove('article-bookmark');
        link.removeAttribute('title');
      }
    };
  }, [container, html, post, daily, viewer]);

  return <div ref={container} className={`article ${className ?? ''}`.trim()} dangerouslySetInnerHTML={{ __html: html }} />;
});
