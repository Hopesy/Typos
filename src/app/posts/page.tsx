import { getAllPosts } from "@/lib/content";
import { PostsContent } from "@/components/posts-content";

export const dynamic = 'force-dynamic';

export default async function PostsPage() {
  const posts = await getAllPosts();

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      <PostsContent initialPosts={posts} />
    </div>
  );
}
