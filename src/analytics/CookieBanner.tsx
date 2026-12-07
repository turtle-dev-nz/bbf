import { closeCookieSettings, setConsent, useConsentState, useCookieBannerVisible } from "./consent";
import "./CookieBanner.css";

/**
 * Small, non-blocking consent card. Shown once (the answer is saved on the device), or again
 * from "Cookie settings" in the footer. "No thanks" is as easy to pick as "Accept".
 */
export function CookieBanner() {
  const visible = useCookieBannerVisible();
  const { consent, settingsOpen } = useConsentState();

  if (!visible) return null;

  return (
    <section className="cookie-banner" role="region" aria-label="Cookie preferences">
      <p className="cookie-banner__title">Help us improve this site?</p>
      <p className="cookie-banner__text">
        We&apos;d like to use Google Analytics cookies to see how people find and use the site. No advertising, and
        nothing is switched on unless you say yes. We&apos;ll remember your choice on this device.
        {settingsOpen && consent && (
          <> You currently have analytics {consent.analytics ? "on" : "off"}.</>
        )}
      </p>
      <div className="cookie-banner__actions">
        <button className="cookie-banner__btn cookie-banner__btn--primary" type="button" onClick={() => setConsent({ analytics: true })}>
          Accept
        </button>
        <button className="cookie-banner__btn" type="button" onClick={() => setConsent({ analytics: false })}>
          No thanks
        </button>
        {settingsOpen && consent && (
          <button className="cookie-banner__link" type="button" onClick={closeCookieSettings}>
            Close
          </button>
        )}
      </div>
    </section>
  );
}
