'use client';

import './shuffle/Shuffle.css';
import dynamic from 'next/dynamic';
import localFont from 'next/font/local';

const pressStart = localFont({
  src: './shuffle/press-start-2p/press-start-2p-latin.woff2',
  weight: '400',
});

// gsap 文字动画，仅客户端渲染：dynamic(ssr:false) 让 gsap 不进服务端 bundle。
const Shuffle = dynamic(() => import('./shuffle/Shuffle'), { ssr: false });

function PixelLine({ text, title = false }: { text: string; title?: boolean }) {
  const Tag = title ? 'h1' : 'p';
  return (
    <Tag aria-label={text} className={`${pressStart.className} ${title ? 'hero-title-style' : 'hero-subtitle-style'}`}>
      <span className="pixel-fallback">{text}</span>
      <Shuffle text={text} tag="span" />
    </Tag>
  );
}

export function HeroTitle() {
  return <PixelLine title text="Typos Blog" />;
}

export function HeroSubtitle() {
  return <PixelLine text="Anchor for code & notes" />;
}
