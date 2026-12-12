export type Bookmark = {
  title?: string;
  description?: string;
  icon?: string;
  image?: string;
};

// 书签只接受标准端口的网页域名。服务端还会在建立连接时检查解析地址。
export function bookmarkUrl(value: string, base?: URL): URL | null {
  if (!value || value.length > 2048 || /[\u0000-\u001f\\]/.test(value)) return null;
  if (!base && !/^https?:\/\//i.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return null;
  const host = url.hostname;
  if (!host.includes('.') || /(?:^|\.)(?:localhost|local|internal|home|lan|arpa|\d+)$/.test(host) || host.endsWith('.')) return null;
  return url;
}
