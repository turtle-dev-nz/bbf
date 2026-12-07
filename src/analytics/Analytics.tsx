import { useEffect, useRef } from "react";
import { useAnalyticsAllowed, useConsentState } from "./consent";
import { disableAnalytics, loadAnalytics, trackPageView } from "./ga";

/**
 * Loads GA once consent is given and sends a page view per route.
 * Render it after <PageMetadata> so the page title is already updated when the view is sent.
 */
export function Analytics({ pathname }: { pathname: string }) {
  const allowed = useAnalyticsAllowed();
  const { consent } = useConsentState();
  const wasAllowed = useRef(allowed);

  useEffect(() => {
    if (allowed) loadAnalytics();
    else if (wasAllowed.current && consent?.analytics === false) disableAnalytics();
    wasAllowed.current = allowed;
  }, [allowed, consent]);

  useEffect(() => {
    if (allowed) trackPageView(pathname, document.title);
  }, [allowed, pathname]);

  return null;
}
