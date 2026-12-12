import { getLocale, getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { SiReact, SiNextdotjs, SiTypescript, SiTailwindcss, SiCloudflare, SiSqlite } from 'react-icons/si';
import LogoLoop from '@/components/logo-loop/LogoLoop';
import { HomeToolIcon } from '@/components/home-tool-icon';
import { getPublicHomeData } from '@/lib/home-manage';
import { getDatabase } from '@/lib/database';
import { APP_VERSION_LABEL } from '@/lib/app-version';
import { dependencies } from '../../../package.json';

const projectsUrl = 'https://github.com/Hopesy/Typos';
const contacts = [
  ['Email', 'zhlhopesy@gmail.com', 'mailto:zhlhopesy@gmail.com'],
  ['GitHub', '@hopesy', 'https://github.com/hopesy'],
  ['Twitter', '@hopesy', 'https://twitter.com/hopesy'],
];

const techLogos = [
  { node: <SiNextdotjs />, title: 'Next.js', href: 'https://nextjs.org' },
  { node: <SiReact />, title: 'React', href: 'https://react.dev' },
  { node: <SiTypescript />, title: 'TypeScript', href: 'https://www.typescriptlang.org' },
  { node: <SiTailwindcss />, title: 'Tailwind CSS', href: 'https://tailwindcss.com' },
  { node: <SiCloudflare />, title: 'Cloudflare Workers', href: 'https://workers.cloudflare.com' },
  { node: <SiSqlite />, title: 'SQLite', href: 'https://www.sqlite.org' },
];

export const dynamic = 'force-dynamic';

export default async function AboutPage() {
  const [t, locale, { status, tools }] = await Promise.all([
    getTranslations('about'), getLocale(), getDatabase().then(getPublicHomeData),
  ]);
  return (
    <div className="mx-auto max-w-4xl space-y-10 px-5 py-10 text-hud sm:py-16">
      <section>
        <div className="mb-4 flex items-center gap-3 font-mono text-xs uppercase tracking-widest text-hud-muted">
          {t('label')}<span className="h-px flex-1 bg-hud-line" />
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-hud-strong sm:text-5xl">Hopesy</h1>
        <p className="mt-4 max-w-xl leading-8">{t('intro')}</p>
      </section>
      <div className="grid grid-cols-1 items-start gap-10 md:grid-cols-2">
        <section className="space-y-4 [overflow-wrap:anywhere]">
          <h2 className="text-lg font-semibold text-hud-strong">{t('now')}</h2>
          <p className="font-mono text-sm"><span className="mr-2 inline-block size-2 rounded-full bg-emerald-500" />{status.text} · {status.location}</p>
          <Link href="/posts" className="inline-flex items-center gap-2 text-sm text-hud-link hover:underline">{t('notes')} →</Link>
        </section>
        {tools.length > 0 && <section>
          <h2 className="mb-1 text-lg font-semibold text-hud-strong">{t('projects')}</h2>
          {tools.map(tool => (
            <a key={tool.id} href={tool.link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 border-b border-hud-line-soft py-3 text-sm hover:text-hud-link">
              <HomeToolIcon name={tool.icon} className="size-4 shrink-0" />
              <b className="truncate">{tool.name}</b><span className="ml-auto truncate text-xs text-hud-muted">{locale === 'en' ? tool.descriptionEn : tool.descriptionZh}</span><ArrowUpRight size={15} />
            </a>
          ))}
        </section>}
        <section>
          <h2 className="mb-3 text-lg font-semibold text-hud-strong">{t('stack')}</h2>
          <p className="text-sm leading-7">Next.js {dependencies.next} · React {dependencies.react} · Tailwind CSS 4 · Cloudflare Workers &amp; D1</p>
          <div className="mt-5 overflow-hidden motion-reduce:hidden">
            <LogoLoop logos={techLogos} speed={20} logoHeight={20} gap={40} fadeOut fadeOutColor="var(--background)" />
          </div>
        </section>
        <section>
          <h2 className="mb-1 text-lg font-semibold text-hud-strong">{t('contact')}</h2>
          {contacts.map(([name, value, url]) => <a key={name} target="_blank" rel="noopener noreferrer" href={url} className="flex justify-between border-b border-hud-line-soft py-3 text-sm hover:text-hud-link">{name}<span>{value} ↗</span></a>)}
        </section>
      </div>
      <a className="inline-block text-sm text-hud-link hover:underline" href={projectsUrl + '/blob/main/CHANGELOG.md'} target="_blank" rel="noopener noreferrer">Typos {APP_VERSION_LABEL} · {t('log')} ↗</a>
    </div>
  );
}
