import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { articleHeading, readingMinutes } from "@/lib/reading";
import { getAllPosts, getRenderedPost } from "@/lib/content";
import { ArchiveLink } from "@/components/archive-link";
import { ArticleBody } from "@/components/article-body";
import TocRail from "@/components/toc-rail";
import Comments from "@/components/comments";
import CodeCopy from "@/components/code-copy";
import { PostNotFound } from "@/components/post-not-found";

export const dynamicParams = true;

export default async function PostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug).trim();
  let data: Awaited<ReturnType<typeof getRenderedPost>> | null = null;

  try {
    data = await getRenderedPost(slug);
  } catch (error) {
    if (!(error instanceof Error && error.message === 'Post not found')) throw error;
  }

  if (!data) {
    return (
      <div className="container mx-auto px-4 py-8">
        <PostNotFound />
      </div>
    );
  }

  const { post } = data;
  const { id, html, toc } = articleHeading(post.title, data.html, data.toc);
  const [posts, t] = await Promise.all([getAllPosts(), getTranslations('posts')]);
  const index = posts.findIndex(item => item.slug === post.slug);
  const neighbors = index < 0 ? [] : [posts[index + 1], posts[index - 1]];

  return (
    <div className="reading-page max-w-3xl mx-auto pt-8 sm:pt-12 pb-20 px-5 sm:px-6">
      <TocRail toc={toc} />
      <div className="bg-transparent">
        <header className="mb-10" data-post-title-block>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-hud-muted mb-4">
            <ArchiveLink slug={post.slug} />
            <span className="max-w-full break-words">{post.category?.split(',').join(' · ')}</span>
            <span className="h-[1px] w-8 bg-hud-line"></span>
            <time>{post.date}</time>
            <span>{t("minutes", { count: readingMinutes(post.content) })}</span>
          </div>
          <h1 id={id} className="[overflow-wrap:anywhere] text-[clamp(1.75rem,5vw,2.5rem)] font-extrabold leading-[1.2] text-hud-strong tracking-[-0.03em] mb-6">
            {post.title}
          </h1>
        </header>

        <div className="mt-10 border-t border-hud-line pt-10">
          <ArticleBody html={html} post={post.slug} />
          <CodeCopy />
        </div>
        <nav aria-label={t('more')} className="my-12 grid grid-cols-2 gap-3 border-t border-hud-line pt-6">
          {neighbors.map((item, i) => item && (
            <Link key={item.slug} href={'/posts/' + encodeURIComponent(item.slug)}
              className={`content-card p-3 sm:p-4 ${i ? "col-start-2 text-right" : ""}`}>
              <span className="text-xs text-hud-muted">{i ? t('next') + ' →' : '← ' + t('prev')}</span>
              <span className="mt-2 line-clamp-2 text-sm font-medium text-hud-strong [overflow-wrap:anywhere]">{item.title}</span>
            </Link>
          ))}
        </nav>
        <Comments
          pageId={slug}
          pageTitle={post.title}
        />
      </div>
    </div>
  );
}
