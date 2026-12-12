'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PostData } from '@/lib/admin-markdown';

function draftKey(filename: string | null) {
  return 'typos:post-draft:' + (filename || 'new');
}

function readDraft(filename: string | null): PostData | null {
  try {
    const item = JSON.parse(localStorage.getItem(draftKey(filename)) || 'null');
    return item && ['title', 'date', 'description', 'content', 'slug', 'cover'].every(key => typeof item[key] === 'string')
      && Array.isArray(item.category) && item.category.every((v: unknown) => typeof v === 'string')
      && typeof item.adminOnly === 'boolean' ? item : null;
  } catch {
    return null;
  }
}

function clearDraft(filename: string | null) {
  try { localStorage.removeItem(draftKey(filename)); } catch { /* Storage can be disabled. */ }
}

export function usePostDraft(active: boolean, filename: string | null, post: PostData) {
  const t = useTranslations('compose');
  const [base, setBase] = useState(post);
  const [saved, setSaved] = useState<PostData | null>(null);
  const [failed, setFailed] = useState(false);
  const dirty = active && (Object.keys(post) as (keyof PostData)[]).some(key =>
    key === 'category' ? post.category.join(',') !== base.category.join(',') : post[key] !== base[key]);

  function open(original: PostData, file: string | null) {
    const local = readDraft(file);
    const restored = local && confirm(t('restore')) ? local : null;
    setBase(original);
    setSaved(restored);
    setFailed(false);
    return restored ?? original;
  }

  function commit(data: PostData) {
    clearDraft(filename);
    setBase(data);
    setSaved(null);
    setFailed(false);
  }

  const persist = useCallback(() => {
    if (saved === post) return;
    try {
      localStorage.setItem(draftKey(filename), JSON.stringify(post));
      setSaved(post);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [filename, post, saved]);

  useEffect(() => {
    if (!active) return;
    if (!dirty) {
      if (saved) clearDraft(filename);
      return;
    }
    const beforeUnload = (e: BeforeUnloadEvent) => {
      persist();
      e.preventDefault();
      e.returnValue = true;
    };
    const onHide = () => { if (document.hidden) persist(); };
    const timer = window.setTimeout(persist, 500);
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [active, dirty, filename, persist, saved]);

  function leave() {
    if (!dirty) return true;
    if (!confirm(t('leave'))) return false;
    persist();
    return true;
  }

  function beginImport(original: PostData) {
    if (readDraft(null) && !confirm(t('replace'))) return false;
    setBase(original);
    setSaved(null);
    setFailed(false);
    return true;
  }

  return { open, commit, beginImport, leave, base, dirty, failed,
    status: dirty ? t(failed ? 'failed' : saved === post ? 'saved' : 'pending') : '' };
}
