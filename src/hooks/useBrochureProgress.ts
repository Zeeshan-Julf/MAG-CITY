import {useCallback, useEffect, useRef} from 'react';
import {isSessionEventFired, trackMagEventOnce} from '../utils/pixel';

const IMAGE_13_INDEX = 12; // 0-indexed: 13th brochure image out of 25
const TOP_RESET_TOLERANCE_PX = 20;
const COMPLETE_SCROLL_RATIO = 0.99;
const SCROLL_KEYS = new Set([
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  'Home',
  'End',
  ' ',
]);

interface UseBrochureProgressOptions {
  imageRefs: React.MutableRefObject<(HTMLImageElement | null)[]>;
  headerRef: React.RefObject<HTMLElement | null>;
  callNowButtonRef: React.RefObject<HTMLElement | null>;
  totalImages: number;
  paused: boolean;
  disabled?: boolean;
}

/**
 * Tracks session-deduplicated manual downward brochure scrolling journeys:
 * - MAG_Brochure50Percent: manual downward journey starting from the top of
 *   the brochure passing the bottom edge of the 13th image (index 12).
 * - MAG_Brochure100Percent: MAG_Brochure50Percent already fired in this tab
 *   session AND visitor reaches >= 99% of actual scrollable height
 *   (scrollY / (scrollHeight - innerHeight)) via downward scroll in a valid
 *   uninterrupted manual journey.
 * - Clicking View Charges immediately invalidates the active journey and
 *   resets incomplete progress; visitor must return to the top to start a
 *   fresh manual downward journey.
 * - Already-fired session events in sessionStorage are never reset.
 */
export function useBrochureProgress({
  imageRefs,
  paused,
  disabled = false,
}: UseBrochureProgressOptions) {
  const isProgrammaticRef = useRef(false);
  const journeyActiveRef = useRef(false);
  const hasManualGestureRef = useRef(false);
  const hasFired50Ref = useRef<boolean>(
    isSessionEventFired('MAG_Brochure50Percent')
  );
  const hasFired100Ref = useRef<boolean>(
    isSessionEventFired('MAG_Brochure100Percent')
  );
  const prevScrollYRef = useRef(
    typeof window !== 'undefined' ? window.scrollY : 0
  );
  const maxJourneyYRef = useRef(0);
  const settleTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingScrollRef = useRef<{isDown: boolean; y: number} | null>(null);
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

  const invalidateJourney = useCallback(() => {
    journeyActiveRef.current = false;
    maxJourneyYRef.current = 0;
    pendingScrollRef.current = null;
  }, []);

  const evaluateScroll = useCallback(
    (currentY: number, isScrollingDown: boolean) => {
      if (
        disabledRef.current ||
        pausedRef.current ||
        isProgrammaticRef.current ||
        !hasManualGestureRef.current
      ) {
        return;
      }

      // Returning manually to the top of the brochure starts a fresh journey.
      if (currentY <= TOP_RESET_TOLERANCE_PX) {
        journeyActiveRef.current = true;
        maxJourneyYRef.current = currentY;
        return;
      }

      if (!journeyActiveRef.current) {
        return;
      }

      // Detect abrupt non-sequential jumps (e.g. End key / scrollbar teleport).
      const maxSingleStepPx = Math.max(window.innerHeight * 1.5, 900);
      if (isScrollingDown && currentY - maxJourneyYRef.current > maxSingleStepPx) {
        invalidateJourney();
        return;
      }

      if (currentY > maxJourneyYRef.current) {
        maxJourneyYRef.current = currentY;
      }

      // Never trigger either brochure event while scrolling upward.
      if (!isScrollingDown) {
        return;
      }

      // Sync session flags in case another code path persisted them.
      if (!hasFired50Ref.current && isSessionEventFired('MAG_Brochure50Percent')) {
        hasFired50Ref.current = true;
      }
      if (
        !hasFired100Ref.current &&
        isSessionEventFired('MAG_Brochure100Percent')
      ) {
        hasFired100Ref.current = true;
      }

      // 1. MAG_Brochure50Percent: bottom edge of 13th brochure image passed.
      if (!hasFired50Ref.current) {
        const img13 = imageRefs.current[IMAGE_13_INDEX];
        if (img13) {
          const rect13 = img13.getBoundingClientRect();
          if (rect13.height > 0 && rect13.bottom <= window.innerHeight) {
            hasFired50Ref.current = true;
            trackMagEventOnce('MAG_Brochure50Percent');
          }
        }
      }

      // 2. MAG_Brochure100Percent: requires Brochure 50% fired in this session
      //    AND >= 99% of actual scrollable height (excluding viewport height).
      if (hasFired50Ref.current && !hasFired100Ref.current) {
        const docHeight = Math.max(
          document.documentElement.scrollHeight,
          document.body ? document.body.scrollHeight : 0
        );
        const maxScrollable = docHeight - window.innerHeight;
        if (maxScrollable > 0 && currentY / maxScrollable >= COMPLETE_SCROLL_RATIO) {
          hasFired100Ref.current = true;
          trackMagEventOnce('MAG_Brochure100Percent');
        }
      }
    },
    [imageRefs, invalidateJourney]
  );

  const scheduleSettleCheck = useCallback(() => {
    clearSettleTimer();
    settleTimerRef.current = window.setTimeout(() => {
      isProgrammaticRef.current = false;
      prevScrollYRef.current = window.scrollY;
      pendingScrollRef.current = null;
      settleTimerRef.current = null;
    }, 280);
  }, [clearSettleTimer]);

  const beginProgrammaticScroll = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    isProgrammaticRef.current = true;
    invalidateJourney();
    prevScrollYRef.current = window.scrollY;
    scheduleSettleCheck();
  }, [invalidateJourney, scheduleSettleCheck]);

  useEffect(() => {
    if (disabled) {
      clearSettleTimer();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    // Only mark journey eligible on initial load if genuinely at the top
    // (excludes browser scroll restoration landing mid-page).
    if (window.scrollY <= TOP_RESET_TOLERANCE_PX) {
      journeyActiveRef.current = true;
      maxJourneyYRef.current = window.scrollY;
    } else {
      journeyActiveRef.current = false;
      maxJourneyYRef.current = 0;
    }
    prevScrollYRef.current = window.scrollY;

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
      if (pausedRef.current || disabledRef.current) return;
      if (target && isProgrammaticNavTarget(target)) return;

      hasManualGestureRef.current = true;
      if (isProgrammaticRef.current) {
        clearSettleTimer();
        isProgrammaticRef.current = false;
        prevScrollYRef.current = window.scrollY;
        pendingScrollRef.current = null;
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
        scheduleSettleCheck();
        return;
      }

      if (pausedRef.current || disabledRef.current || !hasManualGestureRef.current) {
        return;
      }

      if (deltaY === 0) {
        return;
      }

      pendingScrollRef.current = {isDown: deltaY > 0, y: currentY};

      if (rafRef.current !== null) {
        return;
      }
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const pending = pendingScrollRef.current;
        pendingScrollRef.current = null;
        if (pending) {
          evaluateScroll(pending.y, pending.isDown);
        }
      });
    };

    const handleViewportChange = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      pendingScrollRef.current = null;
      prevScrollYRef.current = window.scrollY;
    };

    const handleScrollEnd = () => {
      if (isProgrammaticRef.current) {
        clearSettleTimer();
        isProgrammaticRef.current = false;
        pendingScrollRef.current = null;
        prevScrollYRef.current = window.scrollY;
      }
    };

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
  }, [clearSettleTimer, disabled, evaluateScroll, scheduleSettleCheck]);

  return {beginProgrammaticScroll};
}
