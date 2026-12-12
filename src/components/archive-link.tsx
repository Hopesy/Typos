'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

// Preserve the originating collection in this tab without adding search terms to shared article URLs.
let origin: { slug: string; search: string; top: number } | undefined;

export function rememberArchive(slug: string) {
  origin = { slug, search: location.search, top: scrollY };
  history.replaceState({ ...history.state, typosScroll: scrollY }, '');
}

export function restoreArchive() {
  const top = history.state?.typosScroll ?? (origin?.search === location.search ? origin.top : undefined);
  if (typeof top === 'number') {
    window.scrollTo({ top, behavior: 'instant' });
    history.replaceState({ ...history.state, typosScroll: undefined }, '');
  }
  origin = undefined;
}

export function ArchiveLink({ slug }: { slug: string }) {
  const router = useRouter();
  const t = useTranslations('posts');
  return (
    <Link href="/posts" className="text-hud-link hover:underline" onNavigate={event => {
      if (origin?.slug !== slug) return;
      event.preventDefault();
      router.push('/posts' + origin.search, { scroll: false });
    }}>← {t('archive')}</Link>
  );
}
