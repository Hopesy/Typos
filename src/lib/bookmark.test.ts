import { describe, expect, it } from 'vitest';
import { bookmarkUrl } from '@/lib/bookmark';
import { readBookmark } from '@/lib/bookmark-metadata';

const page = new URL('https://example.org/posts/one');

describe('web bookmarks', () => {
  it('uses Open Graph fields, decodes entities and resolves relative images', () => {
    const data = readBookmark(`
      <title>Default</title>
      <meta name="twitter:title" content="Social title">
      <meta content="Paper &amp;  Ink" property="og:title">
      <meta property="og:description" content="A short description.">
      <base href="/assets/">
      <link rel="shortcut icon" href="icon.png">
      <meta property="og:image" content="//cdn.example.org/cover.jpg">
    `, page);
    expect(data).toEqual({
      title: 'Paper & Ink',
      description: 'A short description.',
      icon: 'https://example.org/assets/icon.png',
      image: 'https://cdn.example.org/cover.jpg',
    });
  });

  it('falls back to ordinary HTML and excludes non-web image addresses and body content', () => {
    const data = readBookmark(`
      <title>Title only</title>
      <meta name="description" content="Plain HTML">
      <meta name="twitter:image" content="data:text/html,invalid">
      <body><meta property="og:title" content="Ignored"></body>
    `, page);
    expect(data.title).toBe('Title only');
    expect(data.description).toBe('Plain HTML');
    expect(data.image).toBeUndefined();
    expect(data.icon).toBe('https://example.org/favicon.ico');
  });

  it('checks redirect destinations with the same restrictions as standalone links', () => {
    expect(bookmarkUrl('../new', page)?.href).toBe('https://example.org/new');
    for (const address of ['//localhost', '//127.0.0.1', 'http://[::1]', 'file:///tmp', 'https://user@example.org/', 'https://example.org:8000']) {
      expect(bookmarkUrl(address, page)).toBeNull();
    }
  });
});
