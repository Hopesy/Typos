import matter from "gray-matter";

export type PostPayload = {
  title: string;
  date?: string;
  description: string;
  category: string;
  slug: string;
  cover: string;
  content: string;
  adminOnly?: boolean;
};

function optionalText(value: unknown) {
  if (value === undefined) return "";
  if (typeof value !== "string") throw new TypeError("Expected text");
  return value;
}

function visibility(value: unknown) {
  if (value === undefined || typeof value === "boolean") return value;
  if (typeof value !== "number" && typeof value !== "string") throw new TypeError("Invalid visibility");
  const text = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(text)) return true;
  if (["0", "false", "no", "off"].includes(text)) return false;
  throw new TypeError("Invalid visibility");
}

export function normalizePostSlug(value: string) {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

export function currentPostDate(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function derivePostSlug(explicit: string, date: string, uniqueValue = crypto.randomUUID()) {
  const explicitSlug = normalizePostSlug(explicit);
  if (explicitSlug) return explicitSlug;

  const datePart = (date || currentPostDate()).replace(/-/g, "").slice(2);
  const uniquePart = normalizePostSlug(uniqueValue).replace(/-/g, "").slice(0, 8) || "post";
  return `${datePart || "post"}-${uniquePart}`;
}

export function firstMarkdownHeading(content: string) {
  let fence: { marker: string; length: number } | null = null;

  for (const line of content.replace(/\r\n/g, "\n").split("\n")) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      const length = fenceMatch[1].length;
      if (!fence) fence = { marker, length };
      else if (marker === fence.marker && length >= fence.length) fence = null;
      continue;
    }

    if (fence) continue;
    const heading = line.match(/^#\s+(.+)$/);
    if (heading?.[1]) return heading[1].trim();
  }

  return "";
}

export function postPayloadFromJson(
  body: Record<string, unknown>,
  uniqueValue?: string,
): PostPayload {
  const date = body.date instanceof Date ? body.date.toISOString().slice(0, 10)
    : optionalText(body.date).split("T")[0] || undefined;
  const content = optionalText(body.content);
  const category = Array.isArray(body.category)
    ? body.category.map(optionalText).map(item => item.trim()).filter(Boolean).join(", ")
    : optionalText(body.category);
  const slug = optionalText(body.slug);
  if (slug && !normalizePostSlug(slug)) throw new TypeError("Invalid slug");
  if ("adminOnly" in body && "admin_only" in body) throw new TypeError("Duplicate visibility");
  return {
    title: optionalText(body.title) || firstMarkdownHeading(content) || "Untitled",
    date, content, category,
    description: optionalText(body.description),
    slug: derivePostSlug(slug, date ?? currentPostDate(), uniqueValue),
    cover: optionalText(body.cover),
    adminOnly: visibility("adminOnly" in body ? body.adminOnly : body.admin_only),
  };
}

export function postPayloadFromMarkdown(raw: string, uniqueValue?: string): PostPayload {
  const text = raw.replace(/^\uFEFF/, "");
  if (text.startsWith("---") && !/^---[ \t]*\r?\n/.test(text)) throw new TypeError("Expected YAML");
  const parsed = matter(text, { engines: { javascript: () => { throw new TypeError("Expected YAML"); } } });
  const data = parsed.data;
  return postPayloadFromJson({
    ...data, category: data.category ?? data.categories, content: parsed.content,
  }, uniqueValue);
}
