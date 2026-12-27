import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Search,
  ShieldCheck,
} from 'lucide-react';

interface DiscoveryHighlightsCarouselProps {
  isActive?: boolean;
}

interface HighlightSlide {
  id: string;
  step: string;
  title: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  body: React.ReactNode;
}

const AUTO_ADVANCE_MS = 4500;

const SLIDES: HighlightSlide[] = [
  {
    id: 'multi-portal',
    step: '01',
    title: 'Multi-Portal Public Discovery',
    icon: Search,
    body: (
      <>
        Searches live public listings on Rent.ph, DotProperty, Lamudi, Rentpad, and
        Carousell—deduplicated with 48-hour feed caching and instant PHP/sqm value checks.
      </>
    ),
  },
  {
    id: 'fb-bridge',
    step: '02',
    title: 'Facebook Marketplace Bridge',
    icon: ClipboardPaste,
    body: (
      <>
        Found a condo on Facebook Marketplace or a Viber group? Tap{' '}
        <strong className="font-semibold text-slate-900">Paste Facebook Listing</strong> to extract
        rent, sqm, and condo tower with personal numbers automatically stripped.
      </>
    ),
  },
  {
    id: 'five-pillar-audit',
    step: '03',
    title: 'On-Demand 5-Pillar Audit',
    icon: ShieldCheck,
    body: (
      <>
        Tap <strong className="font-semibold text-slate-900">Score Livability</strong> on any unit
        you like to run live Google Maps walkability, rush-hour Traffic Tax, UP NOAH flood,
        PHIVOLCS fault, and building review checks.
      </>
    ),
  },
];

export function DiscoveryHighlightsCarousel({
  isActive = true,
}: DiscoveryHighlightsCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isTouching, setIsTouching] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  const remainingMsRef = useRef<number>(AUTO_ADVANCE_MS);
  const timerStartedAtRef = useRef<number | null>(null);
  const programmaticScrollUntilRef = useRef<number>(0);
  const dragStartXRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  const isPaused = isHovered || isFocused || isTouching;

  // Track prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Track browser tab visibility
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setIsPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const goToSlide = useCallback((nextIndex: number, behavior: ScrollBehavior = 'smooth') => {
    const wrapped = ((nextIndex % SLIDES.length) + SLIDES.length) % SLIDES.length;
    remainingMsRef.current = AUTO_ADVANCE_MS;
    setActiveIndex(wrapped);
    const el = trackRef.current;
    if (el) {
      programmaticScrollUntilRef.current = Date.now() + 450;
      el.scrollTo({
        left: wrapped * el.clientWidth,
        behavior,
      });
    }
  }, []);

  // Re-sync scroll position cleanly when Discover tab becomes visible again
  useEffect(() => {
    if (!isActive) return;
    const el = trackRef.current;
    if (!el) return;
    const targetLeft = activeIndexRef.current * el.clientWidth;
    if (Math.abs(el.scrollLeft - targetLeft) > 2) {
      programmaticScrollUntilRef.current = Date.now() + 200;
      el.scrollTo({ left: targetLeft, behavior: 'auto' });
    }
  }, [isActive]);

  // Keep slide aligned on viewport resize
  useEffect(() => {
    const onResize = () => {
      const el = trackRef.current;
      if (!el) return;
      programmaticScrollUntilRef.current = Date.now() + 150;
      el.scrollTo({ left: activeIndexRef.current * el.clientWidth, behavior: 'auto' });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Pause-aware auto-advance timer synced with the CSS progress bar
  useEffect(() => {
    if (!isActive || !isPageVisible || isPaused || prefersReducedMotion) {
      return;
    }

    const delay = Math.max(120, remainingMsRef.current);
    timerStartedAtRef.current = Date.now();

    const timer = window.setTimeout(() => {
      timerStartedAtRef.current = null;
      remainingMsRef.current = AUTO_ADVANCE_MS;
      goToSlide(activeIndexRef.current + 1);
    }, delay);

    return () => {
      window.clearTimeout(timer);
      if (timerStartedAtRef.current !== null) {
        const elapsed = Date.now() - timerStartedAtRef.current;
        remainingMsRef.current = Math.max(120, remainingMsRef.current - elapsed);
        timerStartedAtRef.current = null;
      }
    };
  }, [activeIndex, isActive, isPageVisible, isPaused, prefersReducedMotion, goToSlide]);

  // Sync activeIndex when user manually swipes or trackpad-scrolls
  const handleScroll = () => {
    if (Date.now() < programmaticScrollUntilRef.current) return;
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = trackRef.current;
      if (!el || el.clientWidth <= 0) return;
      const nearest = Math.round(el.scrollLeft / el.clientWidth);
      const clamped = Math.max(0, Math.min(SLIDES.length - 1, nearest));
      if (clamped !== activeIndexRef.current) {
        remainingMsRef.current = AUTO_ADVANCE_MS;
        setActiveIndex(clamped);
      }
    });
  };

  // Support desktop mouse horizontal drag-to-swipe alongside native touch swipe
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      dragStartXRef.current = e.clientX;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || dragStartXRef.current === null) return;
    const deltaX = e.clientX - dragStartXRef.current;
    dragStartXRef.current = null;
    if (Math.abs(deltaX) >= 40) {
      goToSlide(activeIndexRef.current + (deltaX < 0 ? 1 : -1));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToSlide(activeIndex + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToSlide(activeIndex - 1);
    }
  };

  const progressActive = isActive && isPageVisible && !prefersReducedMotion;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="How rental discovery works"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        dragStartXRef.current = null;
      }}
      onFocus={() => setIsFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocused(false);
        }
      }}
      className={`rounded-2xl border transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
        isHovered
          ? 'bg-teal-50/40 border-[#0F766E]/60 ring-2 ring-[#0F766E]/15 shadow-md shadow-teal-900/5'
          : 'bg-white border-slate-200/90 shadow-xs'
      }`}
    >
      {/* Swipeable horizontal slide track */}
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onTouchStart={() => setIsTouching(true)}
        onTouchEnd={() => setIsTouching(false)}
        onTouchCancel={() => setIsTouching(false)}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragStartXRef.current = null;
        }}
        className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar touch-pan-y select-none cursor-grab active:cursor-grabbing"
      >
        {SLIDES.map((slide, idx) => {
          const Icon = slide.icon;
          const isCurrent = idx === activeIndex;
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${SLIDES.length}: ${slide.title}`}
              aria-hidden={!isCurrent}
              className="w-full shrink-0 snap-center px-4 pt-3.5 pb-2.5 sm:px-5 sm:pt-4 sm:pb-3"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-200 ${
                    isHovered
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-teal-50 text-[#0F766E]'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden={true} />
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`text-xs sm:text-sm font-bold tracking-tight transition-colors duration-200 ${
                        isHovered ? 'text-[#0F766E]' : 'text-slate-900'
                      }`}
                    >
                      <span className="font-mono text-[11px] font-semibold text-slate-400 mr-1.5 tabular-nums">
                        {slide.step}
                      </span>
                      {slide.title}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {slide.body}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Compact navigation & progress footer */}
      <div className="px-4 pb-3 pt-1 sm:px-5 flex items-center justify-between gap-3">
        {/* Progress-bar step selectors */}
        <div className="flex items-center gap-1.5 flex-1 max-w-[180px]" role="tablist" aria-label="Select highlight">
          {SLIDES.map((slide, idx) => {
            const isCurrent = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                aria-label={`Show ${slide.title}`}
                onClick={() => goToSlide(idx)}
                className="group py-2 flex-1 cursor-pointer focus-visible:outline-none"
              >
                <span className="block h-1 w-full rounded-full bg-slate-200 overflow-hidden">
                  {isCurrent ? (
                    <span
                      key={activeIndex}
                      className={`block h-full w-full origin-left rounded-full bg-[#0F766E] ${
                        progressActive ? 'animate-carousel-progress' : ''
                      } ${isPaused ? '[animation-play-state:paused]' : ''}`}
                    />
                  ) : (
                    <span className="block h-full w-0 rounded-full bg-slate-400 group-hover:w-full transition-all duration-200" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Counter + compact manual arrows */}
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-slate-400 mr-1">
            {activeIndex + 1}/{SLIDES.length}
          </span>
          <button
            type="button"
            onClick={() => goToSlide(activeIndex - 1)}
            aria-label="Previous highlight"
            className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100/80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => goToSlide(activeIndex + 1)}
            aria-label="Next highlight"
            className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100/80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
