'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

export function VisitTracker({ path }: { path: string }) {
  const t = useTranslations('moments');
  const [count, setCount] = useState<number | null>(null);
  const recorded = useRef(false);
  const moments = path === '/moments';
  useEffect(() => {
    function visit() {
      if (recorded.current || document.hidden || navigator.doNotTrack === '1') return;
      recorded.current = true;
      let lastDay: string | null = null;
      try { lastDay = localStorage.getItem('typos:visit-day'); } catch { /* Storage disabled. */ }
      fetch('/api/visits', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lastDay, moments }), referrerPolicy: 'no-referrer',
      }).then(async response => {
        if (!response.ok) return;
        const data = await response.json();
        if (moments) setCount(data.moments);
        localStorage.setItem('typos:visit-day', data.day);
      }).catch(() => {});
    }
    visit();
    document.addEventListener('visibilitychange', visit);
    return () => document.removeEventListener('visibilitychange', visit);
  }, [moments]);

  return count === null ? null : <span className="text-xs text-hud-muted">{t('views', { count })}</span>;
}
