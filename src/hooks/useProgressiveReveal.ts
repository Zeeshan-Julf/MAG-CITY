import {useEffect, useRef, useState} from 'react';

const VIEW_CHARGES_DELAY_MS = 7_500;
const WHATSAPP_DELAY_MS = 14_500;
const CALL_NOW_DELAY_MS = 18_500;

interface ProgressiveRevealState {
  showViewCharges: boolean;
  showWhatsApp: boolean;
  showCallNow: boolean;
}

/**
 * Tracks elapsed active, visible website time from initial page load:
 * - 0s to 7.5s: brochure images only.
 * - At 7.5s: reveal View Charges (full width, sticky).
 * - At 14.5s: reveal WhatsApp Now (slides in from left while View Charges shrinks to half width).
 * - At 18.5s: reveal the bottom Call Now section.
 * Pauses all timers when the browser tab becomes hidden/inactive, cancels
 * permanently if rejected, and resets only on page refresh/new page load.
 */
export function useProgressiveReveal(disabled = false): ProgressiveRevealState {
  const [showViewCharges, setShowViewCharges] = useState(false);
  const [showWhatsApp, setShowWhatsApp] = useState(false);
  const [showCallNow, setShowCallNow] = useState(false);

  const elapsedVisibleMsRef = useRef(0);
  const visibleStartRef = useRef<number | null>(null);
  const chargesTimerRef = useRef<number | null>(null);
  const whatsappTimerRef = useRef<number | null>(null);
  const callNowTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearTimers = () => {
      if (chargesTimerRef.current !== null) {
        window.clearTimeout(chargesTimerRef.current);
        chargesTimerRef.current = null;
      }
      if (whatsappTimerRef.current !== null) {
        window.clearTimeout(whatsappTimerRef.current);
        whatsappTimerRef.current = null;
      }
      if (callNowTimerRef.current !== null) {
        window.clearTimeout(callNowTimerRef.current);
        callNowTimerRef.current = null;
      }
    };

    if (disabled) {
      visibleStartRef.current = null;
      clearTimers();
      return;
    }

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
      const whatsappRemaining = WHATSAPP_DELAY_MS - elapsed;
      const callNowRemaining = CALL_NOW_DELAY_MS - elapsed;

      if (chargesRemaining <= 0) {
        setShowViewCharges(true);
      }
      if (whatsappRemaining <= 0) {
        setShowWhatsApp(true);
      }
      if (callNowRemaining <= 0) {
        setShowCallNow(true);
        return;
      }

      visibleStartRef.current = performance.now();

      if (chargesRemaining > 0) {
        chargesTimerRef.current = window.setTimeout(() => {
          chargesTimerRef.current = null;
          setShowViewCharges(true);
        }, chargesRemaining);
      }

      if (whatsappRemaining > 0) {
        whatsappTimerRef.current = window.setTimeout(() => {
          whatsappTimerRef.current = null;
          setShowViewCharges(true);
          setShowWhatsApp(true);
        }, whatsappRemaining);
      }

      callNowTimerRef.current = window.setTimeout(() => {
        callNowTimerRef.current = null;
        visibleStartRef.current = null;
        elapsedVisibleMsRef.current = CALL_NOW_DELAY_MS;
        setShowViewCharges(true);
        setShowWhatsApp(true);
        setShowCallNow(true);
      }, callNowRemaining);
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
  }, [disabled]);

  return {showViewCharges, showWhatsApp, showCallNow};
}
