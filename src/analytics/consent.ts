import { useSyncExternalStore } from "react";
import { GA_MEASUREMENT_ID } from "./ga";

/**
 * Cookie consent, remembered on this device (localStorage) so the banner only ever
 * appears once. "Cookie settings" in the footer reopens it to change the choice.
 */

const STORAGE_KEY = "bbf-cookie-consent";
const VERSION = 1; // bump if what we ask consent for changes, to ask again

export type Consent = { analytics: boolean };

type Stored = Consent & { v: number; at: string };

type State = { consent: Consent | null; settingsOpen: boolean };

function read(): Consent | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Stored>;
    if (parsed.v !== VERSION || typeof parsed.analytics !== "boolean") return null;
    return { analytics: parsed.analytics };
  } catch {
    // Storage blocked (private mode, strict settings): treat as "not decided" for this visit.
    return null;
  }
}

let state: State = { consent: typeof window === "undefined" ? null : read(), settingsOpen: false };
const listeners = new Set<() => void>();

function emit(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

export function setConsent(consent: Consent) {
  try {
    const stored: Stored = { ...consent, v: VERSION, at: new Date().toISOString() };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Can't persist: the choice still applies for this visit.
  }
  emit({ consent, settingsOpen: false });
}

export function openCookieSettings() {
  emit({ ...state, settingsOpen: true });
}

export function closeCookieSettings() {
  emit({ ...state, settingsOpen: false });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useConsentState(): State {
  return useSyncExternalStore(subscribe, () => state);
}

/** Analytics may run: a measurement ID is configured and the visitor said yes. */
export function useAnalyticsAllowed(): boolean {
  const { consent } = useConsentState();
  return Boolean(GA_MEASUREMENT_ID) && consent?.analytics === true;
}

/** The banner is on screen (used to keep other bottom-of-screen UI out of its way). */
export function useCookieBannerVisible(): boolean {
  const { consent, settingsOpen } = useConsentState();
  return Boolean(GA_MEASUREMENT_ID) && (consent === null || settingsOpen);
}
