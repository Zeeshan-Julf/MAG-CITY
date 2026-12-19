export type MagCustomEvent =
  | 'MAG_PageView'
  | 'MAG_Brochure50Percent'
  | 'MAG_Brochure100Percent'
  | 'MAG_WhatsAppConfirm'
  | 'MAG_ViewChargesClick'
  | 'MAG_CallNow';

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    __MAG_PIXEL_INITIALIZED__?: boolean;
    __MAG_EVENTS_FIRED__?: Set<MagCustomEvent>;
  }
}

const localFiredEvents = new Set<MagCustomEvent>();

function getFiredSet(): Set<MagCustomEvent> {
  if (!window.__MAG_EVENTS_FIRED__) {
    window.__MAG_EVENTS_FIRED__ = new Set<MagCustomEvent>();
  }
  return window.__MAG_EVENTS_FIRED__;
}

/**
 * Fires each custom MAG_ Meta Pixel event at most once per page load.
 * Backed by a persistent in-memory registry that resets only on refresh.
 * Sends no personal information parameters and never throws if blocked.
 */
export function trackMagEventOnce(eventName: MagCustomEvent): void {
  if (typeof window === 'undefined') {
    return;
  }
  const windowFired = getFiredSet();
  if (localFiredEvents.has(eventName) || windowFired.has(eventName)) {
    return;
  }
  localFiredEvents.add(eventName);
  windowFired.add(eventName);

  try {
    if (typeof window.fbq === 'function') {
      window.fbq('trackCustom', eventName);
    }
  } catch {
    // Keep all user flows functional even if Meta Pixel is blocked.
  }
}
