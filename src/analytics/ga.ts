/**
 * Google Analytics 4, loaded only after the visitor accepts analytics cookies.
 * Nothing is requested from Google before that. With no measurement ID set
 * (local dev, staging) analytics is off and no cookie banner is shown.
 */

export const GA_MEASUREMENT_ID: string = import.meta.env.VITE_GA_MEASUREMENT_ID ?? "";

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

let loaded = false;

function gtag(...args: unknown[]) {
  window.gtag?.(...args);
}

export function loadAnalytics() {
  if (!GA_MEASUREMENT_ID) return;
  (window as unknown as Record<string, unknown>)[`ga-disable-${GA_MEASUREMENT_ID}`] = false;
  if (loaded) return;
  loaded = true;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtagShim() {
    // gtag.js expects the Arguments object itself, not an array.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };

  // Analytics only: no advertising storage, personalisation or Google Signals.
  gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "granted",
  });
  gtag("js", new Date());
  // Page views are sent by hand on each route change (this is a single-page app).
  gtag("config", GA_MEASUREMENT_ID, { send_page_view: false, allow_google_signals: false });

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
  document.head.appendChild(script);
}

/** Stop sending and clear GA's cookies (when someone changes their answer to "no"). */
export function disableAnalytics() {
  if (!GA_MEASUREMENT_ID) return;
  (window as unknown as Record<string, unknown>)[`ga-disable-${GA_MEASUREMENT_ID}`] = true;

  const host = window.location.hostname;
  const domains = ["", host, `.${host}`, `.${host.replace(/^www\./, "")}`];
  document.cookie
    .split(";")
    .map((c) => c.split("=")[0].trim())
    .filter((name) => name === "_ga" || name.startsWith("_ga_"))
    .forEach((name) => {
      domains.forEach((d) => {
        document.cookie = `${name}=; Max-Age=0; path=/${d ? `; domain=${d}` : ""}`;
      });
    });
}

export function trackPageView(path: string, title: string) {
  if (!loaded) return;
  gtag("event", "page_view", { page_path: path, page_title: title, page_location: window.location.href });
}

/** Custom events, e.g. trackEvent("donate_open", { location: "hero" }). No-op until analytics is on. */
export function trackEvent(name: string, params: Record<string, string | number> = {}) {
  if (!loaded) return;
  gtag("event", name, params);
}
