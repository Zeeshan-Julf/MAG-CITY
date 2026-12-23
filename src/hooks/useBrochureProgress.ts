import {useCallback, useEffect, useRef} from 'react';
import {trackMagEventOnce} from '../utils/pixel';

type Interval = [number, number];

const MERGE_EPSILON = 0.005;
const HALF_THRESHOLD = 0.5;
const COMPLETE_COVERAGE_THRESHOLD = 0.95;
const BOTTOM_TOLERANCE_PX = 10;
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
  if (e - s <= 0.001) {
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

/**
 * Returns the contiguous uniquely viewed fraction starting from the very top
 * of the brochure (image 0, position 0). Stops immediately at any skipped gap.
 */
function getContiguousTopCoverageRatio(
  intervalsList: Interval[][],
  totalImages: number
): number {
  let covered = 0;
  for (let i = 0; i < totalImages; i++) {
    const list = intervalsList[i];
    if (list.length === 0 || list[0][0] > MERGE_EPSILON) {
      break;
    }
    const end = list[0][1];
    covered += clamp01(end);
    if (end < 1 - MERGE_EPSILON) {
      break;
    }
  }
  return covered / totalImages;
}

function getUniqueCoverageRatio(
  intervalsList: Interval[][],
  totalImages: number
): number {
  let total = 0;
  for (let i = 0; i < totalImages; i++) {
    total += getIntervalCoverage(intervalsList[i]);
  }
  return total / totalImages;
}

function isAtAbsoluteBottom(currentScrollY: number): boolean {
  const docHeight = Math.max(
    document.documentElement.scrollHeight,
    document.body ? document.body.scrollHeight : 0
  );
  const viewportHeight = window.innerHeight;
  if (docHeight <= viewportHeight) {
    return false;
  }
  return currentScrollY + viewportHeight >= docHeight - BOTTOM_TOLERANCE_PX;
}

interface UseBrochureProgressOptions {
  imageRefs: React.MutableRefObject<(HTMLImageElement | null)[]>;
  headerRef: React.RefObject<HTMLElement | null>;
  callNowButtonRef: React.RefObject<HTMLElement | null>;
  totalImages: number;
  paused: boolean;
  disabled?: boolean;
}

/**
 * Tracks strict manual brochure scroll milestones:
 * - MAG_Brochure50Percent: manual downward scroll reaching >= 50% contiguous
 *   brochure coverage from the top without skipping earlier sections.
 * - MAG_Brochure100Percent: MAG_Brochure50Percent already fired, >= 95%
 *   unique manual brochure coverage (excluding skipped sections), manual
 *   downward scrolling, and arrival at the absolute bottom of the webpage
 *   (including the final Call Now section).
 * - Excludes upward scrolling for triggers, programmatic scrolling, repeated
 *   scroll distance accumulation, layout shifts, image loads, and resizes.
 */
export function useBrochureProgress({
  imageRefs,
  headerRef,
  callNowButtonRef,
  totalImages,
  paused,
  disabled = false,
}: UseBrochureProgressOptions) {
  const viewedIntervalsRef = useRef<Interval[][]>(
    Array.from({length: totalImages}, () => [])
  );
  const isProgrammaticRef = useRef(false);
  const awaitingManualScrollRef = useRef(false);
  const hasManualGestureRef = useRef(false);
  const hasFired50Ref = useRef(false);
  const hasFired100Ref = useRef(false);
  const prevScrollYRef = useRef(
    typeof window !== 'undefined' ? window.scrollY : 0
  );
  const pendingDownwardRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const pausedRef = useRef(paused);
  const disabledRef = useRef(disabled);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const recordVisibleBrochureSlices = useCallback((): {
    headerBottom: number;
    viewportBottom: number;
  } | null => {
    const headerBottom = headerRef.current
      ? Math.max(0, headerRef.current.getBoundingClientRect().bottom)
      : 0;
    const viewportBottom = window.innerHeight;
    if (viewportBottom <= headerBottom) {
      return null;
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

    return {headerBottom, viewportBottom};
  }, [headerRef, imageRefs, totalImages]);

  const evaluateManualScrollStep = useCallback(
    (isScrollingDown: boolean) => {
      if (
        disabledRef.current ||
        pausedRef.current ||
        isProgrammaticRef.current ||
        awaitingManualScrollRef.current ||
        !hasManualGestureRef.current
      ) {
        return;
      }

      const bounds = recordVisibleBrochureSlices();
      if (!bounds || !isScrollingDown) {
        return;
      }

      const intervalsList = viewedIntervalsRef.current;

      if (!hasFired50Ref.current) {
        const contiguousRatio = getContiguousTopCoverageRatio(
          intervalsList,
          totalImages
        );
        if (contiguousRatio >= HALF_THRESHOLD) {
          hasFired50Ref.current = true;
          trackMagEventOnce('MAG_Brochure50Percent');
        }
      }

      if (hasFired50Ref.current && !hasFired100Ref.current) {
        const uniqueRatio = getUniqueCoverageRatio(intervalsList, totalImages);
        if (uniqueRatio >= COMPLETE_COVERAGE_THRESHOLD) {
          const atBottom = isAtAbsoluteBottom(window.scrollY);
          const btnRect = callNowButtonRef.current?.getBoundingClientRect();
          const callNowInView = Boolean(
            btnRect &&
              btnRect.height > 0 &&
              btnRect.top >= bounds.headerBottom &&
              btnRect.bottom <= bounds.viewportBottom + BOTTOM_TOLERANCE_PX
          );

          if (atBottom && callNowInView) {
            hasFired100Ref.current = true;
            trackMagEventOnce('MAG_Brochure100Percent');
          }
        }
      }
    },
    [callNowButtonRef, recordVisibleBrochureSlices, totalImages]
  );

  const scheduleSettleCheck = useCallback(() => {
    clearSettleTimer();
    settleTimerRef.current = window.setTimeout(() => {
      isProgrammaticRef.current = false;
      prevScrollYRef.current = window.scrollY;
      pendingDownwardRef.current = false;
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
    pendingDownwardRef.current = false;
    prevScrollYRef.current = window.scrollY;
    scheduleSettleCheck();
  }, [scheduleSettleCheck]);

  useEffect(() => {
    if (disabled) {
      clearSettleTimer();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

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

    const registerManualGesture = (target?: EventTarget | null) => {
      if (pausedRef.current) return;
      if (target && isProgrammaticNavTarget(target)) return;

      hasManualGestureRef.current = true;
      if (isProgrammaticRef.current || awaitingManualScrollRef.current) {
        clearSettleTimer();
        isProgrammaticRef.current = false;
        awaitingManualScrollRef.current = false;
        prevScrollYRef.current = window.scrollY;
        pendingDownwardRef.current = false;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY !== 0) {
        registerManualGesture(e.target);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      registerManualGesture(e.target);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (isScrollbarPointerDown(e)) {
        registerManualGesture(e.target);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) {
        registerManualGesture(e.target);
      }
    };

    const handleScroll = () => {
      const currentY = window.scrollY;
      const deltaY = currentY - prevScrollYRef.current;
      prevScrollYRef.current = currentY;

      if (isProgrammaticRef.current) {
        pendingDownwardRef.current = false;
        scheduleSettleCheck();
        return;
      }

      if (
        pausedRef.current ||
        awaitingManualScrollRef.current ||
        !hasManualGestureRef.current
      ) {
        pendingDownwardRef.current = false;
        return;
      }

      // Ignore zero-movement scroll events caused by layout shifts or image loads.
      if (deltaY === 0) {
        return;
      }

      pendingDownwardRef.current = deltaY > 0;

      if (rafRef.current !== null) {
        return;
      }
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        evaluateManualScrollStep(pendingDownwardRef.current);
      });
    };

    const handleViewportChange = () => {
      // Exclude resizing and orientation changes from qualifying scroll activity.
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      pendingDownwardRef.current = false;
      prevScrollYRef.current = window.scrollY;
    };

    const handleScrollEnd = () => {
      if (isProgrammaticRef.current) {
        clearSettleTimer();
        isProgrammaticRef.current = false;
        pendingDownwardRef.current = false;
        prevScrollYRef.current = window.scrollY;
      }
    };

    // Seed initial top-of-brochure area only if starting at scrollY === 0.
    // Does not trigger any milestone before genuine manual downward scrolling.
    const initialRaf = window.requestAnimationFrame(() => {
      if (window.scrollY === 0) {
        recordVisibleBrochureSlices();
      }
      prevScrollYRef.current = window.scrollY;
    });

    window.addEventListener('wheel', handleWheel, {passive: true});
    window.addEventListener('touchmove', handleTouchMove, {passive: true});
    window.addEventListener('pointerdown', handlePointerDown, {passive: true});
    window.addEventListener('keydown', handleKeyDown, {passive: true});
    window.addEventListener('scroll', handleScroll, {passive: true});
    window.addEventListener('scrollend', handleScrollEnd, {passive: true});
    window.addEventListener('resize', handleViewportChange, {passive: true});
    window.addEventListener('orientationchange', handleViewportChange, {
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
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('orientationchange', handleViewportChange);
    };
  }, [
    clearSettleTimer,
    disabled,
    evaluateManualScrollStep,
    recordVisibleBrochureSlices,
    scheduleSettleCheck,
  ]);

  return {beginProgrammaticScroll};
}
