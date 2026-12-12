'use client';

import { useTranslations } from 'next-intl';

export default function PageError({ retry }: { retry: () => void }) {
  const t = useTranslations('aria');
  return (
    <div role="alert" className="mx-auto flex min-h-[55vh] flex-col items-center justify-center gap-4 px-6">
      <p className="text-hud">{t('failed')}</p>
      <button onClick={retry} className="rounded-md border border-hud-line bg-card px-5 py-2 text-sm">{t('retry')}</button>
    </div>
  );
}
