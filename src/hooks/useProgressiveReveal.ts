import {useEffect, useRef, useState} from 'react';

const VIEW_CHARGES_DELAY_MS = 7_000;
const SECONDARY_ACTIONS_DELAY_MS = 10_000;

interface ProgressiveRevealState {
  showViewCharges: boolean;
  showSecondaryActions: boolean;
}

/**
 * Tracks elapsed visible website time from initial page load:
 * - 0s to 7s: brochure images only.
 * - At 7s: reveal View Charges (full width, sticky).
 * - At 10s: reveal WhatsApp Now (slides in from left) and Call Now section simultaneously.
 * Pauses while the tab is hidden or minimized and resets only on page refresh/load.
 */
export function useProgressiveReveal(): ProgressiveRevealState {
  const [showViewCharges, setShowViewCharges] = useState(false);
  const [showSecondaryActions, setShowSecondaryActions] = useState(false);

  const elapsedVisibleMsRef = useRef(0);
  const visibleStartRef = useRef<number | null>(null);
  const chargesTimerRef = useRef<number | null>(null);
  const secondaryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearTimers = () => {
      if (chargesTimerRef.current !== null) {
        window.clearTimeout(chargesTimerRef.current);
        chargesTimerRef.current = null;
      }
      if (secondaryTimerRef.current !== null) {
        window.clearTimeout(secondaryTimerRef.current);
        secondaryTimerRef.current = null;
      }
    };

    const syncElapsed = () => {
      if (visibleStartRef.current !== null) {
        elapsedVisibleMsRef.current +=
          performance.now() - visibleStartRef.current;
        visibleStartRef.current = null;
      }
    };

    const pause = () => {
      syncElapsed();
      clearTimers();
    };

    const scheduleRemaining = () => {
      if (document.visibilityState !== 'visible') {
        return;
      }

      const elapsed = elapsedVisibleMsRef.current;
      const chargesRemaining = VIEW_CHARGES_DELAY_MS - elapsed;
      const secondaryRemaining = SECONDARY_ACTIONS_DELAY_MS - elapsed;

      if (chargesRemaining <= 0) {
        setShowViewCharges(true);
      }
      if (secondaryRemaining <= 0) {
        setShowSecondaryActions(true);
        return;
      }

      visibleStartRef.current = performance.now();

      if (chargesRemaining > 0) {
        chargesTimerRef.current = window.setTimeout(() => {
          chargesTimerRef.current = null;
          setShowViewCharges(true);
        }, chargesRemaining);
      }

      secondaryTimerRef.current = window.setTimeout(() => {
        secondaryTimerRef.current = null;
        visibleStartRef.current = null;
        elapsedVisibleMsRef.current = SECONDARY_ACTIONS_DELAY_MS;
        setShowViewCharges(true);
        setShowSecondaryActions(true);
      }, secondaryRemaining);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleRemaining();
      } else {
        pause();
      }
    };

    scheduleRemaining();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      pause();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return {showViewCharges, showSecondaryActions};
}
