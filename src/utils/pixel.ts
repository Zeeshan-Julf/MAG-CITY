export type MagCustomEvent =
  | 'MAG_PageView'
  | 'MAG_Brochure50Percent'
  | 'MAG_Brochure100Percent'
  | 'MAG_QualifiedIntent'
  | 'MAG_CallNow';

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    __MAG_PIXEL_INITIALIZED__?: boolean;
    __MAG_EVENTS_FIRED__?: Set<MagCustomEvent>;
  }
}

function getFiredSet(): Set<MagCustomEvent> {
  if (!window.__MAG_EVENTS_FIRED__) {
    window.__MAG_EVENTS_FIRED__ = new Set<MagCustomEvent>();
  }
  return window.__MAG_EVENTS_FIRED__;
}

/**
 * Fires each custom MAG_ Meta Pixel event at most once per page visit.
 * Sends no personal information parameters and never throws if blocked.
 */
export function trackMagEventOnce(eventName: MagCustomEvent): void {
  if (typeof window === 'undefined') {
    return;
  }
  const fired = getFiredSet();
  if (fired.has(eventName)) {
    return;
  }
  fired.add(eventName);

  try {
    if (typeof window.fbq === 'function') {
      window.fbq('trackCustom', eventName);
    }
  } catch {
    // Keep all user flows functional even if Meta Pixel is blocked.
  }
}
