import { bookmarkUrl, type Bookmark } from '@/lib/bookmark';
import { readBookmark } from '@/lib/bookmark-metadata';

const MAX_BYTES = 96 * 1024;
const headers = { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Typos-Bookmark/1.0' };

async function requestPage(url: URL, signal: AbortSignal) {
  // Workers 的公网出口由 global_fetch_strictly_public 约束。逐跳处理，不转发访客请求头。
  if (globalThis.navigator?.userAgent === 'Cloudflare-Workers') {
    return fetch(url, { headers, signal, redirect: 'manual', cache: 'no-store' });
  }

  // Node 使用校验过的解析结果直接建立连接，保留原域名做 Host 和 TLS 证书校验。
  const { lookup } = await import('node:dns');
  const { default: ipaddr } = await import('ipaddr.js');
  const http = url.protocol === 'https:' ? await import('node:https') : await import('node:http');
  const { Readable } = await import('node:stream');
  return new Promise<Response>((resolve, reject) => {
    http.get(url, {
      signal, headers, agent: false,
      lookup(hostname, options, done) {
        lookup(hostname, { all: true }, (error, addresses) => {
          const targets = addresses?.filter(({ address }) => ipaddr.process(address).range() === 'unicast');
          if (!targets?.length) return done(error ?? new Error('No public address'), '');
          if (options.all) return done(null, targets);
          done(null, targets[0].address, targets[0].family);
        });
      },
    }, (res) => {
      const status = res.statusCode && res.statusCode >= 200 && res.statusCode < 600 ? res.statusCode : 500;
      if (status !== 200) res.destroy();
      resolve(new Response(status === 200 ? Readable.toWeb(res) as ReadableStream : null, {
        status,
        headers: { 'content-type': res.headers['content-type'] ?? '', location: res.headers.location ?? '' },
      }));
    }).on('error', reject);
  });
}

async function readHead(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let html = '';
  let remaining = MAX_BYTES;
  try {
    while (remaining > 0) {
      const { value, done } = await reader.read();
      if (done) break;
      const offset = Math.max(0, html.length - 8);
      html += decoder.decode(value.subarray(0, remaining), { stream: true });
      remaining -= value.byteLength;
      const end = html.slice(offset).search(/<\/head>/i);
      if (end !== -1) return html.slice(0, offset + end + 7);
    }
    return html + decoder.decode();
  } finally {
    await reader.cancel();
  }
}

async function fetchBookmark(start: URL): Promise<Bookmark> {
  const signal = AbortSignal.timeout(4500);
  let url: URL | null = start;
  for (let hop = 0; url && hop <= 3; hop++) {
    const response = await requestPage(url, signal);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      url = bookmarkUrl(response.headers.get('location') ?? '', url);
      continue;
    }
    if (response.status !== 200 || !response.body || !/^(text\/html|application\/xhtml\+xml)\b/i.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel();
      break;
    }
    return readBookmark(await readHead(response.body), url);
  }
  return {};
}

// 仅缓存已提取的公开字段，避免在不同 Worker 请求间共享进行中的 I/O。
const cache = new Map<string, { until: number; data: Bookmark }>();

export async function getBookmark(url: URL): Promise<Bookmark> {
  const key = url.href.split('#')[0];
  const cached = cache.get(key);
  if (cached && cached.until > Date.now()) return cached.data;

  const data: Bookmark = await fetchBookmark(url).catch(() => ({}));
  if (cache.size >= 256) cache.delete(cache.keys().next().value!);
  cache.set(key, { data, until: Date.now() + (data.title ? 3_600_000 : 60_000) });
  return data;
}
