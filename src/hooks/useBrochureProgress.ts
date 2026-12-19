import {useCallback, useEffect, useRef} from 'react';
import {trackMagEventOnce} from '../utils/pixel';

type Interval = [number, number];

const MERGE_EPSILON = 0.002;
const COMPLETE_THRESHOLD = 0.985;
const HALF_THRESHOLD = 0.5;
const SCROLL_KEYS = new Set([
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  'Home',
  'End',
  ' ',
]);

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function mergeInterval(intervals: Interval[], start: number, end: number): void {
  const s = clamp01(start);
  const e = clamp01(end);
  if (e - s <= MERGE_EPSILON) {
    return;
  }

  intervals.push([s, e]);
  intervals.sort((a, b) => a[0] - b[0]);

  let writeIdx = 0;
  for (let i = 1; i < intervals.length; i++) {
    const current = intervals[writeIdx];
    const next = intervals[i];
    if (next[0] <= current[1] + MERGE_EPSILON) {
      if (next[1] > current[1]) {
        current[1] = next[1];
      }
    } else {
      writeIdx += 1;
      intervals[writeIdx] = next;
    }
  }
  intervals.length = writeIdx + 1;
}

function getIntervalCoverage(intervals: Interval[]): number {
  let total = 0;
  for (let i = 0; i < intervals.length; i++) {
    total += intervals[i][1] - intervals[i][0];
  }
  return clamp01(total);
}

interface UseBrochureProgressOptions {
  imageRefs: React.MutableRefObject<(HTMLImageElement | null)[]>;
  headerRef: React.RefObject<HTMLElement | null>;
  totalImages: number;
  paused: boolean;
}

/**
 * Tracks cumulative, uniquely viewed brochure content during natural scrolling.
 * Excludes sticky navigation, final Call Now CTA, and programmatic scrolling
 * triggered by "View Charges".
 */
export function useBrochureProgress({
  imageRefs,
  headerRef,
  totalImages,
  paused,
}: UseBrochureProgressOptions) {
  const viewedIntervalsRef = useRef<Interval[][]>(
    Array.from({length: totalImages}, () => [])
  );
  const isProgrammaticRef = useRef(false);
  const awaitingNaturalScrollRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const recordVisibleBand = useCallback(() => {
    if (
      pausedRef.current ||
      isProgrammaticRef.current ||
      awaitingNaturalScrollRef.current
    ) {
      return;
    }

    const headerBottom = headerRef.current
      ? Math.max(0, headerRef.current.getBoundingClientRect().bottom)
      : 0;
    const viewportBottom = window.innerHeight;
    if (viewportBottom <= headerBottom) {
      return;
    }

    const intervalsList = viewedIntervalsRef.current;
    let totalCoverage = 0;

    for (let i = 0; i < totalImages; i++) {
      const img = imageRefs.current[i];
      if (img) {
        const rect = img.getBoundingClientRect();
        if (rect.height > 0) {
          const visTop = Math.max(rect.top, headerBottom);
          const visBottom = Math.min(rect.bottom, viewportBottom);
          if (visBottom > visTop) {
            const startFrac = (visTop - rect.top) / rect.height;
            const endFrac = (visBottom - rect.top) / rect.height;
            mergeInterval(intervalsList[i], startFrac, endFrac);
          }
        }
      }
      totalCoverage += getIntervalCoverage(intervalsList[i]);
    }

    const ratio = totalCoverage / totalImages;
    if (ratio >= HALF_THRESHOLD) {
      trackMagEventOnce('MAG_Brochure50Percent');
    }

    const lastImageIntervals = intervalsList[totalImages - 1];
    const reachedFinalBottom = lastImageIntervals.some(
      ([, end]) => end >= COMPLETE_THRESHOLD
    );

    if (ratio >= COMPLETE_THRESHOLD && reachedFinalBottom) {
      trackMagEventOnce('MAG_Brochure100Percent');
    }
  }, [headerRef, imageRefs, totalImages]);

  const scheduleSettleCheck = useCallback(() => {
    clearSettleTimer();
    settleTimerRef.current = window.setTimeout(() => {
      isProgrammaticRef.current = false;
      settleTimerRef.current = null;
    }, 260);
  }, [clearSettleTimer]);

  const beginProgrammaticScroll = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    isProgrammaticRef.current = true;
    awaitingNaturalScrollRef.current = true;
    scheduleSettleCheck();
  }, [scheduleSettleCheck]);

  useEffect(() => {
    const isProgrammaticNavTarget = (target: EventTarget | null): boolean => {
      return (
        target instanceof Element &&
        target.closest('[data-programmatic-nav="true"]') !== null
      );
    };

    const resumeNaturalTracking = (target?: EventTarget | null) => {
      if (pausedRef.current) return;
      if (target && isProgrammaticNavTarget(target)) return;
      if (isProgrammaticRef.current || awaitingNaturalScrollRef.current) {
        clearSettleTimer();
        isProgrammaticRef.current = false;
        awaitingNaturalScrollRef.current = false;
      }
    };

    const handleWheel = () => resumeNaturalTracking();
    const handleTouchMove = (e: TouchEvent) => resumeNaturalTracking(e.target);
    const handleTouchStart = (e: TouchEvent) => resumeNaturalTracking(e.target);
    const handlePointerDown = (e: PointerEvent) =>
      resumeNaturalTracking(e.target);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) {
        resumeNaturalTracking(e.target);
      }
    };

    const handleScroll = () => {
      if (isProgrammaticRef.current) {
        scheduleSettleCheck();
        return;
      }
      if (pausedRef.current || awaitingNaturalScrollRef.current) {
        return;
      }
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        recordVisibleBand();
      });
    };

    const handleScrollEnd = () => {
      if (isProgrammaticRef.current) {
        clearSettleTimer();
        isProgrammaticRef.current = false;
      }
    };

    // Record the initial naturally visible brochure area on load
    const initialRaf = window.requestAnimationFrame(() => {
      recordVisibleBand();
    });

    window.addEventListener('wheel', handleWheel, {passive: true});
    window.addEventListener('touchstart', handleTouchStart, {passive: true});
    window.addEventListener('touchmove', handleTouchMove, {passive: true});
    window.addEventListener('pointerdown', handlePointerDown, {passive: true});
    window.addEventListener('keydown', handleKeyDown, {passive: true});
    window.addEventListener('scroll', handleScroll, {passive: true});
    window.addEventListener('scrollend', handleScrollEnd, {passive: true});
    window.addEventListener('resize', handleScroll, {passive: true});

    return () => {
      window.cancelAnimationFrame(initialRaf);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      clearSettleTimer();
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('scrollend', handleScrollEnd);
      window.removeEventListener('resize', handleScroll);
    };
  }, [clearSettleTimer, recordVisibleBand, scheduleSettleCheck]);

  return {beginProgrammaticScroll};
}
