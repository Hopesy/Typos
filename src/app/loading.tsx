import { getTranslations } from 'next-intl/server';

export default async function Loading() {
  const t = await getTranslations('aria');
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-6 py-12" role="status">
      <span className="sr-only">{t('loading')}</span>
      <div className="fixed inset-x-0 top-0 z-[90] h-0.5 overflow-hidden"><div className="page-pending h-full w-1/3 bg-[#cc7654]" /></div>
      <div className="h-7 w-1/2 rounded bg-hud-soft" />
      {[1, 2, 3].map(i => <div key={i} className="space-y-3 rounded-lg border border-hud-line-soft p-5 motion-safe:animate-pulse">
        <div className="h-4 w-2/3 rounded bg-hud-soft" /><div className="h-3 rounded bg-hud-soft" />
      </div>)}
    </div>
  );
}
