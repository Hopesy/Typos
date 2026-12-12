import { parse, type DefaultTreeAdapterTypes as Html } from 'parse5';
import { bookmarkUrl, type Bookmark } from '@/lib/bookmark';

function child(parent: Html.ParentNode, tag: string) {
  return parent.childNodes.find((node): node is Html.Element => 'tagName' in node && node.tagName === tag);
}

export function readBookmark(html: string, page: URL): Bookmark {
  const document = parse(html);
  const root = child(document, 'html');
  const head = root && child(root, 'head');
  if (!head) return {};

  const meta = new Map<string, string>();
  let base = page;
  let icon: string | undefined;
  let title: string | undefined;
  for (const node of head.childNodes) {
    if (!('tagName' in node)) continue;
    const attr = (key: string) => node.attrs.find(({ name }) => name === key)?.value.trim();
    if (node.tagName === 'meta') {
      const key = (attr('property') || attr('name'))?.toLowerCase();
      const value = attr('content');
      if (key && value && !meta.has(key)) meta.set(key, value);
    } else if (node.tagName === 'title') {
      const text = node.childNodes[0];
      if (text && 'value' in text) title = text.value;
    } else if (node.tagName === 'link' && attr('rel')?.toLowerCase().split(/\s+/).includes('icon')) {
      icon ||= attr('href');
    } else if (node.tagName === 'base') {
      base = bookmarkUrl(attr('href') ?? '', page) ?? page;
    }
  }

  const text = (value?: string) => value?.replace(/\s+/g, ' ').trim().slice(0, 320) || undefined;
  const asset = (value?: string) => {
    const url = value && bookmarkUrl(value, base);
    return url && url.protocol === 'https:' ? url.href : undefined;
  };
  return {
    title: text(meta.get('og:title') || meta.get('twitter:title') || title),
    description: text(meta.get('og:description') || meta.get('twitter:description') || meta.get('description')),
    image: asset(meta.get('og:image:secure_url') || meta.get('og:image') || meta.get('twitter:image')),
    icon: asset(icon || new URL('/favicon.ico', page).href),
  };
}
