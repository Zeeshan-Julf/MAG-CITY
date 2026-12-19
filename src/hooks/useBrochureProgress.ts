import {useCallback, useEffect, useRef} from 'react';
import {trackMagEventOnce} from '../utils/pixel';

type Interval = [number, number];

const MERGE_EPSILON = 0.002;
const HALF_THRESHOLD = 0.5;
const COMPLETE_THRESHOLD = 0.98;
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
  callNowButtonRef: React.RefObject<HTMLAnchorElement | null>;
  totalImages: number;
  paused: boolean;
}

/**
 * Tracks cumulative, uniquely viewed brochure content during manual scrolling.
 * - Excludes sticky navigation, final Call Now section, and programmatic
 *   scrolling triggered by "View Charges".
 * - Uses normalized [0, 1] intervals per brochure image so progress stays
 *   accurate across lazy loading, window resizes, and orientation changes.
 * - MAG_Brochure50Percent requires manual scroll + >= 50% unique coverage.
 * - MAG_Brochure100Percent requires manual scroll + >= 98% unique coverage
 *   AND the full Call Now button visible within the viewport.
 */
export function useBrochureProgress({
  imageRefs,
  headerRef,
  callNowButtonRef,
  totalImages,
  paused,
}: UseBrochureProgressOptions) {
  const viewedIntervalsRef = useRef<Interval[][]>(
    Array.from({length: totalImages}, () => [])
  );
  const isProgrammaticRef = useRef(false);
  const awaitingManualScrollRef = useRef(false);
  const hasManuallyScrolledRef = useRef(false);
  const lastScrollYRef = useRef(
    typeof window !== 'undefined' ? window.scrollY : 0
  );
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

  const evaluateMilestones = useCallback(
    (headerBottom: number, viewportBottom: number) => {
      if (!hasManuallyScrolledRef.current) {
        return;
      }

      const intervalsList = viewedIntervalsRef.current;
      let totalCoverage = 0;
      for (let i = 0; i < totalImages; i++) {
        totalCoverage += getIntervalCoverage(intervalsList[i]);
      }

      const ratio = totalCoverage / totalImages;
      if (ratio >= HALF_THRESHOLD) {
        trackMagEventOnce('MAG_Brochure50Percent');
      }

      if (ratio >= COMPLETE_THRESHOLD) {
        const btnRect = callNowButtonRef.current?.getBoundingClientRect();
        const isCallNowFullyVisible = Boolean(
          btnRect &&
            btnRect.height > 0 &&
            btnRect.top >= headerBottom &&
            btnRect.bottom <= viewportBottom
        );

        if (isCallNowFullyVisible) {
          trackMagEventOnce('MAG_Brochure100Percent');
        }
      }
    },
    [callNowButtonRef, totalImages]
  );

  const recordVisibleBand = useCallback(
    (allowMilestoneCheck: boolean) => {
      if (
        pausedRef.current ||
        isProgrammaticRef.current ||
        awaitingManualScrollRef.current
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
      for (let i = 0; i < totalImages; i++) {
        const img = imageRefs.current[i];
        if (!img) {
          continue;
        }
        const rect = img.getBoundingClientRect();
        if (rect.height <= 0) {
          continue;
        }
        const visTop = Math.max(rect.top, headerBottom);
        const visBottom = Math.min(rect.bottom, viewportBottom);
        if (visBottom > visTop) {
          const startFrac = (visTop - rect.top) / rect.height;
          const endFrac = (visBottom - rect.top) / rect.height;
          mergeInterval(intervalsList[i], startFrac, endFrac);
        }
      }

      if (allowMilestoneCheck) {
        evaluateMilestones(headerBottom, viewportBottom);
      }
    },
    [evaluateMilestones, headerRef, imageRefs, totalImages]
  );

  const scheduleSettleCheck = useCallback(() => {
    clearSettleTimer();
    settleTimerRef.current = window.setTimeout(() => {
      isProgrammaticRef.current = false;
      lastScrollYRef.current = window.scrollY;
      settleTimerRef.current = null;
    }, 280);
  }, [clearSettleTimer]);

  const beginProgrammaticScroll = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    isProgrammaticRef.current = true;
    awaitingManualScrollRef.current = true;
    scheduleSettleCheck();
  }, [scheduleSettleCheck]);

  useEffect(() => {
    const isProgrammaticNavTarget = (target: EventTarget | null): boolean => {
      return (
        target instanceof Element &&
        target.closest('[data-programmatic-nav="true"]') !== null
      );
    };

    const isScrollbarPointerDown = (event: PointerEvent): boolean => {
      return (
        event.clientX >= document.documentElement.clientWidth ||
        event.clientY >= document.documentElement.clientHeight
      );
    };

    const markManualScrollIntent = (target?: EventTarget | null) => {
      if (pausedRef.current) return;
      if (target && isProgrammaticNavTarget(target)) return;

      hasManuallyScrolledRef.current = true;
      if (isProgrammaticRef.current || awaitingManualScrollRef.current) {
        clearSettleTimer();
        isProgrammaticRef.current = false;
        awaitingManualScrollRef.current = false;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY !== 0 || e.deltaX !== 0) {
        markManualScrollIntent(e.target);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      markManualScrollIntent(e.target);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (isScrollbarPointerDown(e)) {
        markManualScrollIntent(e.target);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) {
        markManualScrollIntent(e.target);
      }
    };

    const queueBandRecord = (allowMilestoneCheck: boolean) => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        recordVisibleBand(allowMilestoneCheck);
      });
    };

    const handleScroll = () => {
      const currentY = window.scrollY;
      const moved = Math.abs(currentY - lastScrollYRef.current) > 0;
      lastScrollYRef.current = currentY;

      if (isProgrammaticRef.current) {
        scheduleSettleCheck();
        return;
      }

      if (pausedRef.current || awaitingManualScrollRef.current) {
        return;
      }

      if (moved) {
        hasManuallyScrolledRef.current = true;
      }

      queueBandRecord(hasManuallyScrolledRef.current);
    };

    const handleResizeOrOrientation = () => {
      if (
        pausedRef.current ||
        isProgrammaticRef.current ||
        awaitingManualScrollRef.current
      ) {
        return;
      }
      queueBandRecord(hasManuallyScrolledRef.current);
    };

    const handleScrollEnd = () => {
      if (isProgrammaticRef.current) {
        clearSettleTimer();
        isProgrammaticRef.current = false;
        lastScrollYRef.current = window.scrollY;
      }
    };

    // Seed initially visible top area without firing milestones before manual scrolling
    const initialRaf = window.requestAnimationFrame(() => {
      recordVisibleBand(false);
    });

    window.addEventListener('wheel', handleWheel, {passive: true});
    window.addEventListener('touchmove', handleTouchMove, {passive: true});
    window.addEventListener('pointerdown', handlePointerDown, {passive: true});
    window.addEventListener('keydown', handleKeyDown, {passive: true});
    window.addEventListener('scroll', handleScroll, {passive: true});
    window.addEventListener('scrollend', handleScrollEnd, {passive: true});
    window.addEventListener('resize', handleResizeOrOrientation, {passive: true});
    window.addEventListener('orientationchange', handleResizeOrOrientation, {
      passive: true,
    });

    return () => {
      window.cancelAnimationFrame(initialRaf);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      clearSettleTimer();
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('scrollend', handleScrollEnd);
      window.removeEventListener('resize', handleResizeOrOrientation);
      window.removeEventListener(
        'orientationchange',
        handleResizeOrOrientation
      );
    };
  }, [clearSettleTimer, recordVisibleBand, scheduleSettleCheck]);

  return {beginProgrammaticScroll};
}
