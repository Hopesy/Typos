import type { TocItem } from './content';

export function readingMinutes(markdown: string) {
  const words = markdown.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{Script=Latin}\p{N}_]+/gu) ?? [];
  return Math.max(1, Math.ceil(words.length / 250));
}

// 仅合并开头的同名一级标题，保留旧标题锚点。
export function articleHeading(title: string, html: string, toc: TocItem[]) {
  const first = toc[0];
  const heading = /^\s*<h1\b[^>]*>[\s\S]*?<\/h1>\s*/i.exec(html);
  const normalize = (value: string) => value.replace(/\s+/g, '').toLowerCase();
  const same = first && [first.text, first.text.replace(/^【[^】]+】/, '')]
    .some(text => normalize(text) === normalize(title));
  if (!heading || !same) return { html, toc };
  const rest = toc.slice(1);
  const offset = rest.length ? Math.min(...rest.map(item => item.depth)) - 1 : 0;
  return {
    id: first.id,
    html: html.slice(heading[0].length),
    toc: offset ? rest.map(item => ({ ...item, depth: item.depth - offset })) : rest,
  };
}
