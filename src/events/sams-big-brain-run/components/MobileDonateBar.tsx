import { useEffect, useState } from "react";
import { useCookieBannerVisible } from "../../../analytics/consent";
import { useCampaignModals } from "../context/campaignModals";
import { useCampaignStatsContext } from "../context/campaignStats";
import "./MobileDonateBar.css";

/** Elements that already have a donate button (or the footer): the bar steps aside while they're on screen. */
const HIDE_SELECTOR = "[data-hides-donate-bar]";

/**
 * Slim "Back Sam" bar pinned to the bottom of the screen on phones, once you've scrolled
 * past the first screen. Desktop has the donate button in the header, so it's hidden there (CSS).
 */
export function MobileDonateBar({ suppressed = false }: { suppressed?: boolean }) {
  const { openDonate } = useCampaignModals();
  const stats = useCampaignStatsContext();
  const bannerVisible = useCookieBannerVisible();
  const [scrolledPast, setScrolledPast] = useState(false);
  const [blocked, setBlocked] = useState(0);

  useEffect(() => {
    const onScroll = () => setScrolledPast(window.scrollY > window.innerHeight * 0.75);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const visible = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) visible.add(e.target);
        else visible.delete(e.target);
      }
      setBlocked(visible.size);
    });
    document.querySelectorAll(HIDE_SELECTOR).forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const show = scrolledPast && blocked === 0 && !bannerVisible && !suppressed;
  const total = !stats.isLoading && !stats.failed && stats.total > 0 ? stats.total : null;

  return (
    <div className={`bbr-donate-bar${show ? " is-visible" : ""}`} aria-hidden={!show} inert={!show}>
      <span className="bbr-donate-bar-text">
        {total !== null ? (
          <>
            <strong>${Math.round(total).toLocaleString("en-NZ")}</strong> raised so far
          </>
        ) : (
          "Every dollar counts"
        )}
      </span>
      <button className="bbr-btn bbr-btn--sm" type="button" onClick={() => openDonate("sticky_bar")}>
        Back Sam
      </button>
    </div>
  );
}
