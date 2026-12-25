import {isPropertyRejected} from './rejection';

export type MagCustomEvent =
  | 'MAG_PageView'
  | 'MAG_Brochure50Percent'
  | 'MAG_Brochure100Percent'
  | 'MAG_ViewChargesClick'
  | 'MAG_WhatsAppConfirm'
  | 'MAG_CallNow'
  | 'MAG_PropertyInterest'
  | 'Unqualifed_mag';

const PROPERTY_INTEREST_TRIGGERS = new Set<MagCustomEvent>([
  'MAG_ViewChargesClick',
  'MAG_Brochure100Percent',
  'MAG_WhatsAppConfirm',
  'MAG_CallNow',
]);

const SESSION_FIRED_KEYS: Record<MagCustomEvent, string> = {
  MAG_PageView: 'mag_event_fired_MAG_PageView',
  MAG_Brochure50Percent: 'mag_event_fired_MAG_Brochure50Percent',
  MAG_Brochure100Percent: 'mag_event_fired_MAG_Brochure100Percent',
  MAG_ViewChargesClick: 'mag_event_fired_MAG_ViewChargesClick',
  MAG_WhatsAppConfirm: 'mag_event_fired_MAG_WhatsAppConfirm',
  MAG_CallNow: 'mag_event_fired_MAG_CallNow',
  MAG_PropertyInterest: 'mag_event_fired_MAG_PropertyInterest',
  Unqualifed_mag: 'mag_event_fired_Unqualifed_mag',
};

const SESSION_EVENT_ID_KEYS: Record<MagCustomEvent, string> = {
  MAG_PageView: 'mag_event_id_MAG_PageView',
  MAG_Brochure50Percent: 'mag_event_id_MAG_Brochure50Percent',
  MAG_Brochure100Percent: 'mag_event_id_MAG_Brochure100Percent',
  MAG_ViewChargesClick: 'mag_event_id_MAG_ViewChargesClick',
  MAG_WhatsAppConfirm: 'mag_event_id_MAG_WhatsAppConfirm',
  MAG_CallNow: 'mag_event_id_MAG_CallNow',
  MAG_PropertyInterest: 'mag_event_id_MAG_PropertyInterest',
  Unqualifed_mag: 'mag_event_id_Unqualifed_mag',
};

const CAPI_RETRY_DELAY_MS = 1_500;
const FBP_WAIT_TIMEOUT_MS = 1_200;
const FBP_POLL_INTERVAL_MS = 100;
const SESSION_FBC_KEY = 'mag_meta_fbc';
const DIRECT_CAPI_ENABLED = false;

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    __MAG_PIXEL_INITIALIZED__?: boolean;
    __MAG_EVENTS_FIRED__?: Set<MagCustomEvent>;
    __MAG_EVENT_IDS__?: Partial<Record<MagCustomEvent, string>>;
  }
}

const localFiredEvents = new Set<MagCustomEvent>();
let inMemoryFbc: string | undefined;

const FBCLID_PATTERN = /^[A-Za-z0-9._-]+$/;
const FBC_PATTERN = /^fb\.\d+\.\d+\.[A-Za-z0-9._-]+$/;
const FBP_PATTERN = /^fb\.\d+\.\d+\.\d+$/;

export function isSessionEventFired(eventName: MagCustomEvent): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return (
      window.sessionStorage.getItem(SESSION_FIRED_KEYS[eventName]) === 'true'
    );
  } catch {
    return false;
  }
}

function getOrCreatePersistedEventId(eventName: MagCustomEvent): string {
  const idKey = SESSION_EVENT_ID_KEYS[eventName];
  try {
    const existing = window.sessionStorage.getItem(idKey);
    if (existing && existing.trim().length > 0) {
      return existing;
    }
  } catch {
    // Fall through to in-memory map / new ID generation.
  }

  const memId = getEventIdMap()[eventName];
  if (memId && memId.trim().length > 0) {
    return memId;
  }

  const created = generateEventId(eventName);
  try {
    window.sessionStorage.setItem(idKey, created);
  } catch {
    // In-memory map still preserves the ID for this page load.
  }
  return created;
}

function persistEventLock(eventName: MagCustomEvent, eventId: string): void {
  localFiredEvents.add(eventName);
  getFiredSet().add(eventName);
  getEventIdMap()[eventName] = eventId;

  try {
    window.sessionStorage.setItem(SESSION_EVENT_ID_KEYS[eventName], eventId);
    window.sessionStorage.setItem(SESSION_FIRED_KEYS[eventName], 'true');
  } catch {
    // In-memory sets still guard against duplicates if storage is restricted.
  }
}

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

function isValidFbc(value: string | undefined): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 512 &&
    FBC_PATTERN.test(value)
  );
}

function isValidFbp(value: string | undefined): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 256 &&
    FBP_PATTERN.test(value)
  );
}

function getValidFbpCookie(): string | undefined {
  const raw = getCookieValue('_fbp')?.trim();
  return isValidFbp(raw) ? raw : undefined;
}

function getValidFbcCookie(): string | undefined {
  const raw = getCookieValue('_fbc')?.trim();
  return isValidFbc(raw) ? raw : undefined;
}

function readPersistedFbc(): string | undefined {
  if (isValidFbc(inMemoryFbc)) {
    return inMemoryFbc;
  }
  try {
    const stored = window.sessionStorage.getItem(SESSION_FBC_KEY)?.trim();
    if (isValidFbc(stored)) {
      inMemoryFbc = stored;
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes.
  }
  return undefined;
}

function persistFbc(fbc: string): void {
  inMemoryFbc = fbc;
  try {
    window.sessionStorage.setItem(SESSION_FBC_KEY, fbc);
  } catch {
    // In-memory value still preserves fbc for this page load.
  }
}

function extractFbclidFromUrl(urlStr: string): string | undefined {
  try {
    const url = new URL(urlStr);
    const raw = url.searchParams.get('fbclid')?.trim();
    if (!raw || raw.length > 512 || !FBCLID_PATTERN.test(raw)) {
      return undefined;
    }
    return raw;
  } catch {
    return undefined;
  }
}

/**
 * Returns a genuine _fbc value from cookie, sessionStorage, or a real fbclid
 * query parameter formatted per Meta's spec: fb.1.<timestamp_ms>.<fbclid>.
 * Never fabricates click IDs or persists anything after rejection.
 */
function getOrCaptureFbc(sourceUrl?: string): string | undefined {
  if (typeof window === 'undefined' || isPropertyRejected()) {
    return undefined;
  }

  const cookieFbc = getValidFbcCookie();
  const storedFbc = readPersistedFbc();
  const fbclid = extractFbclidFromUrl(sourceUrl ?? window.location.href);

  if (fbclid) {
    const suffix = `.${fbclid}`;
    if (cookieFbc && cookieFbc.endsWith(suffix)) {
      persistFbc(cookieFbc);
      return cookieFbc;
    }
    if (storedFbc && storedFbc.endsWith(suffix)) {
      return storedFbc;
    }
    const createdFbc = `fb.1.${Date.now()}.${fbclid}`;
    persistFbc(createdFbc);
    return createdFbc;
  }

  if (cookieFbc) {
    persistFbc(cookieFbc);
    return cookieFbc;
  }

  return storedFbc;
}

if (typeof window !== 'undefined' && !isPropertyRejected()) {
  getOrCaptureFbc();
}

function dispatchCapiRequest(
  eventName: MagCustomEvent,
  eventId: string,
  eventTime: number,
  eventSourceUrl: string,
  fbc: string | undefined,
  allowRetry: boolean
): void {
  try {
    if (typeof fetch !== 'function' || isPropertyRejected()) {
      return;
    }
    const fbp = getValidFbpCookie();
    const resolvedFbc = getValidFbcCookie() ?? fbc ?? readPersistedFbc();
    const payload = {
      eventName,
      eventId,
      eventTime,
      eventSourceUrl,
      fbp,
      fbc: resolvedFbc,
    };
    void fetch('/api/meta-capi', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      credentials: 'same-origin',
      body: JSON.stringify(payload),
      keepalive: true,
    })
      .then((res) => {
        if (allowRetry && res.status >= 500 && !isPropertyRejected()) {
          window.setTimeout(() => {
            dispatchCapiRequest(
              eventName,
              eventId,
              eventTime,
              eventSourceUrl,
              resolvedFbc,
              false
            );
          }, CAPI_RETRY_DELAY_MS);
        }
      })
      .catch(() => {
        if (allowRetry && !isPropertyRejected()) {
          window.setTimeout(() => {
            dispatchCapiRequest(
              eventName,
              eventId,
              eventTime,
              eventSourceUrl,
              resolvedFbc,
              false
            );
          }, CAPI_RETRY_DELAY_MS);
        }
      });
  } catch {
    // Keep all user flows functional even if network requests are blocked.
  }
}

function sendCapiEvent(
  eventName: MagCustomEvent,
  eventId: string,
  allowRetry: boolean
): void {
  if (!DIRECT_CAPI_ENABLED) {
    return;
  }
  if (typeof fetch !== 'function' || isPropertyRejected()) {
    return;
  }

  const eventTime = Math.floor(Date.now() / 1000);
  const eventSourceUrl = window.location.href;
  const fbc = getOrCaptureFbc(eventSourceUrl);

  // If _fbp is already available or this is an interactive event (such as
  // WhatsApp/Call redirect), dispatch immediately with zero added delay.
  if (eventName !== 'MAG_PageView' || getValidFbpCookie()) {
    dispatchCapiRequest(
      eventName,
      eventId,
      eventTime,
      eventSourceUrl,
      fbc,
      allowRetry
    );
    return;
  }

  // Bounded short wait for async fbevents.js to populate _fbp on MAG_PageView.
  // Never suppresses or indefinitely delays MAG_PageView.
  const deadline = Date.now() + FBP_WAIT_TIMEOUT_MS;
  const waitForFbp = () => {
    if (isPropertyRejected()) {
      return;
    }
    if (getValidFbpCookie() || Date.now() >= deadline) {
      dispatchCapiRequest(
        eventName,
        eventId,
        eventTime,
        eventSourceUrl,
        fbc,
        allowRetry
      );
      return;
    }
    window.setTimeout(waitForFbp, FBP_POLL_INTERVAL_MS);
  };
  window.setTimeout(waitForFbp, FBP_POLL_INTERVAL_MS);
}

/**
 * Centralized session-based event dispatcher for all seven MAG_ custom events.
 * Checks persistent sessionStorage BEFORE dispatching to either Meta Pixel or CAPI,
 * locks the status + eventId immediately BEFORE dispatch to block simultaneous
 * duplicates, and reuses the original eventId on any transient retry.
 * Never clears or resets any sessionStorage key during page load or navigation.
 */
export function trackMagEventOnce(eventName: MagCustomEvent): void {
  if (typeof window === 'undefined' || isPropertyRejected()) {
    return;
  }

  // Always check persistent sessionStorage first, backed by in-memory guard
  // for same-tick concurrent calls or restricted storage modes.
  if (
    isSessionEventFired(eventName) ||
    localFiredEvents.has(eventName) ||
    getFiredSet().has(eventName)
  ) {
    return;
  }

  // Generate or retrieve persistent eventId and lock sessionStorage BEFORE dispatch.
  const eventId = getOrCreatePersistedEventId(eventName);
  persistEventLock(eventName, eventId);

  try {
    if (typeof window.fbq === 'function') {
      window.fbq('trackCustom', eventName, {}, {eventID: eventId});
    }
  } catch {
    // Keep all user flows functional even if Meta Pixel is blocked.
  }

  sendCapiEvent(eventName, eventId, true);

  if (PROPERTY_INTEREST_TRIGGERS.has(eventName)) {
    trackMagEventOnce('MAG_PropertyInterest');
  }
}
