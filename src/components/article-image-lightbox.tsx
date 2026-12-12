'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

type LightboxImage = {
  src: string;
  alt: string;
  caption: string;
};

const IMAGE_SELECTOR = '.article img:not(.article-bookmark img), .moments-gallery img';

function describe(candidate: HTMLImageElement): LightboxImage {
  const caption = candidate.closest('figure')?.querySelector('figcaption');
  const text = caption ? Array.from(caption.childNodes, node => node.textContent?.trim()).filter(Boolean).join(' · ') : '';
  return { src: candidate.currentSrc || candidate.src, alt: candidate.alt, caption: text };
}

export default function ArticleImageLightbox() {
  const tr = useTranslations('imageViewer');
  const gallery = useTranslations('moments');
  const [image, setImage] = useState<LightboxImage | null>(null);
  const [showActualSize, setShowActualSize] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const triggerRef = useRef<HTMLImageElement | null>(null);
  const [slides, setSlides] = useState<HTMLImageElement[]>([]);
  const touch = useRef(0);
  const isOpen = !!image;

  const step = useCallback((direction: number) => {
    if (slides.length < 2 || !triggerRef.current) return;
    const index = (slides.indexOf(triggerRef.current) + direction + slides.length) % slides.length;
    const target = slides[index];
    triggerRef.current = target;
    setShowActualSize(false);
    setImage(describe(target));
  }, [slides]);

  useEffect(() => {
    const openImage = (candidate: HTMLImageElement) => {
      const src = candidate.currentSrc || candidate.src;
      if (!src) return;

      triggerRef.current = candidate;
      const group = candidate.closest('.moments-gallery');
      setSlides(group ? Array.from(group.querySelectorAll<HTMLImageElement>('img')) : []);
      setShowActualSize(false);
      setImage(describe(candidate));
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement) || !target.matches(IMAGE_SELECTOR)) return;

      if (target.closest('a')) event.preventDefault();
      openImage(target);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement) || !target.matches(IMAGE_SELECTOR)) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;

      event.preventDefault();
      openImage(target);
    };

    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setImage(null);
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
      triggerRef.current?.focus();
    };
  }, [isOpen, step]);

  if (!image) return null;

  return (
    <div
      className="fixed inset-0 z-[160] flex flex-col bg-black/92 text-neutral-200 backdrop-blur-md animate-in fade-in duration-150"
      onTouchStart={e => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        const distance = touch.current - e.changedTouches[0].clientX;
        if (!showActualSize && Math.abs(distance) > 55) step(Math.sign(distance));
      }}
      role="dialog"
      aria-modal="true"
      aria-label={tr('dialogLabel')}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setImage(null);
      }}
    >
      <div className="flex h-14 shrink-0 items-center border-b border-white/10 px-3 sm:px-5">
        <span className="min-w-0 truncate font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-400">
          {image.caption || image.alt || tr('dialogLabel')}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {slides.length > 1 && <>
            <button className="grid size-10 place-items-center" type="button" aria-label={gallery('previous')} onClick={() => step(-1)}><ChevronLeft size={19} /></button>
            <button className="grid size-10 place-items-center" type="button" aria-label={gallery('next')} onClick={() => step(1)}><ChevronRight size={19} /></button>
          </>}
          <button
            type="button"
            onClick={() => setShowActualSize((value) => !value)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
            title={showActualSize ? tr('fitToScreen') : tr('actualSize')}
            aria-label={showActualSize ? tr('fitToScreen') : tr('actualSize')}
            aria-pressed={showActualSize}
          >
            {showActualSize ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
          </button>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setImage(null)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
            title={tr('close')}
            aria-label={tr('close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        className={`min-h-0 flex-1 overflow-auto p-3 sm:p-6 ${showActualSize ? 'block' : 'flex items-center justify-center'}`}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setImage(null);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- article images can use arbitrary remote URLs and are shown at their original resolution. */}
        <img
          src={image.src}
          alt={image.alt}
          onClick={() => setShowActualSize((value) => !value)}
          className={`mx-auto block cursor-zoom-in object-contain shadow-2xl transition-[max-width,max-height] duration-200 ${
            showActualSize
              ? 'max-h-none max-w-none cursor-zoom-out'
              : 'max-h-[calc(100svh-5.5rem)] max-w-[calc(100vw-1.5rem)] sm:max-w-[calc(100vw-3rem)]'
          }`}
        />
      </div>
    </div>
  );
}
