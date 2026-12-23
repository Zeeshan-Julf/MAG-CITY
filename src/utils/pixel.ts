import {isPropertyRejected} from './rejection';

export type MagCustomEvent =
  | 'MAG_PageView'
  | 'MAG_Brochure50Percent'
  | 'MAG_Brochure100Percent'
  | 'MAG_ViewChargesClick'
  | 'MAG_WhatsAppConfirm'
  | 'MAG_CallNow'
  | 'MAG_PropertyInterest';

const PROPERTY_INTEREST_TRIGGERS = new Set<MagCustomEvent>([
  'MAG_ViewChargesClick',
  'MAG_Brochure100Percent',
  'MAG_WhatsAppConfirm',
  'MAG_CallNow',
]);

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    __MAG_PIXEL_INITIALIZED__?: boolean;
    __MAG_EVENTS_FIRED__?: Set<MagCustomEvent>;
    __MAG_EVENT_IDS__?: Partial<Record<MagCustomEvent, string>>;
  }
}

const localFiredEvents = new Set<MagCustomEvent>();

function getFiredSet(): Set<MagCustomEvent> {
  if (!window.__MAG_EVENTS_FIRED__) {
    window.__MAG_EVENTS_FIRED__ = new Set<MagCustomEvent>();
  }
  return window.__MAG_EVENTS_FIRED__;
}

function getEventIdMap(): Partial<Record<MagCustomEvent, string>> {
  if (!window.__MAG_EVENT_IDS__) {
    window.__MAG_EVENT_IDS__ = {};
  }
  return window.__MAG_EVENT_IDS__;
}

function generateEventId(eventName: MagCustomEvent): string {
  try {
    if (
      typeof crypto !== 'undefined' &&
      typeof crypto.randomUUID === 'function'
    ) {
      return `${eventName}_${crypto.randomUUID()}`;
    }
  } catch {
    // Fallback below if randomUUID is unavailable.
  }
  const rand = Math.random().toString(36).slice(2, 12);
  return `${eventName}_${Date.now()}_${rand}`;
}

function getCookieValue(name: string): string | undefined {
  try {
    const prefix = `${name}=`;
    const parts = document.cookie.split(';');
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i].trim();
      if (part.startsWith(prefix)) {
        return decodeURIComponent(part.slice(prefix.length));
      }
    }
  } catch {
    // Ignore cookie read errors.
  }
  return undefined;
}

function sendCapiEvent(eventName: MagCustomEvent, eventId: string): void {
  try {
    if (typeof fetch !== 'function') {
      return;
    }
    const payload = {
      eventName,
      eventId,
      eventTime: Math.floor(Date.now() / 1000),
      eventSourceUrl: window.location.href,
      fbp: getCookieValue('_fbp'),
      fbc: getCookieValue('_fbc'),
    };
    void fetch('/api/meta-capi', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Never break user flows if CAPI endpoint is unreachable or blocked.
    });
  } catch {
    // Keep all user flows functional even if network requests are blocked.
  }
}

/**
 * Fires each custom MAG_ event at most once per page load across both
 * Meta Pixel (browser) and Conversions API (server) with identical eventName
 * and eventId for deduplication.
 * Immediately blocked if the visitor has rejected the property.
 * Automatically triggers MAG_PropertyInterest (OR logic, once per page load)
 * when any of MAG_ViewChargesClick, MAG_Brochure100Percent,
 * MAG_WhatsAppConfirm, or MAG_CallNow fires.
 */
export function trackMagEventOnce(eventName: MagCustomEvent): void {
  if (typeof window === 'undefined' || isPropertyRejected()) {
    return;
  }

  const windowFired = getFiredSet();
  if (localFiredEvents.has(eventName) || windowFired.has(eventName)) {
    return;
  }

  const eventId = generateEventId(eventName);
  localFiredEvents.add(eventName);
  windowFired.add(eventName);
  getEventIdMap()[eventName] = eventId;

  try {
    if (typeof window.fbq === 'function') {
      window.fbq('trackCustom', eventName, {}, {eventID: eventId});
    }
  } catch {
    // Keep all user flows functional even if Meta Pixel is blocked.
  }

  sendCapiEvent(eventName, eventId);

  if (PROPERTY_INTEREST_TRIGGERS.has(eventName)) {
    trackMagEventOnce('MAG_PropertyInterest');
  }
}
