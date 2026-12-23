const REJECTION_STORAGE_KEY = 'mag_city_studio_rejected';

declare global {
  interface Window {
    __MAG_PROPERTY_REJECTED__?: boolean;
  }
}

let inMemoryRejected = false;

export function isPropertyRejected(): boolean {
  if (inMemoryRejected) {
    return true;
  }
  if (typeof window === 'undefined') {
    return false;
  }
  if (window.__MAG_PROPERTY_REJECTED__ === true) {
    inMemoryRejected = true;
    return true;
  }
  try {
    if (window.sessionStorage.getItem(REJECTION_STORAGE_KEY) === 'true') {
      inMemoryRejected = true;
      window.__MAG_PROPERTY_REJECTED__ = true;
      return true;
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes.
  }
  return false;
}

export function markPropertyRejected(): void {
  inMemoryRejected = true;
  if (typeof window === 'undefined') {
    return;
  }
  window.__MAG_PROPERTY_REJECTED__ = true;
  try {
    window.sessionStorage.setItem(REJECTION_STORAGE_KEY, 'true');
  } catch {
    // In-memory flag still enforces rejection for the current page visit.
  }
}
