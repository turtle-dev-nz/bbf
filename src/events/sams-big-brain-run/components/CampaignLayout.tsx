import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { FiMenu, FiX, FiInstagram, FiFacebook } from "react-icons/fi";
import { ROUTES } from "../../../app/routes";
import { openCookieSettings } from "../../../analytics/consent";
import { GA_MEASUREMENT_ID, trackEvent } from "../../../analytics/ga";
import { CampaignModalsContext, type CampaignModals, type DonateSource } from "../context/campaignModals";
import { CampaignStatsContext } from "../context/campaignStats";
import { useCampaignStats } from "../hooks/useCampaignStats";
import { DonationModal } from "./DonationModal";
import { ContactModal, type ContactTopic } from "./ContactModal";
import { StoryModal } from "./StoryModal";
import { GeorgieModal } from "./GeorgieModal";
import { PartnerModal } from "./PartnerModal";
import { MobileDonateBar } from "./MobileDonateBar";
import { ThanksToast } from "./ThanksToast";
import { NoBrainer } from "./NoBrainer";
import { BBR_MONEY_LINE, BBR_SITE_OWNER, BBR_SOCIAL, type PartnerId } from "../data/content";
import { LIVE_TRACKING_ON, RAISELY_EMBED_URL, SHOW_CREW, SPLIT_DONATIONS_ON } from "../config";
import badge from "../../../assets/campaigns/bigBrainRun/sams-bigbrainrun27-badge-ochre.webp";
import "../styles/base.css";
import "../styles/campaign.css";
import "./CampaignLayout.css";

const FOLLOW_LABEL = LIVE_TRACKING_ON ? "Live Tracking" : "Follow Sam";

const NAV_LINKS = [
  { to: ROUTES.theRun, label: "The Run" },
  { to: ROUTES.follow, label: FOLLOW_LABEL },
  { to: ROUTES.registry, label: "The Registry" },
  { to: ROUTES.faq, label: "FAQ" },
] as const;

/** After the donation form closes, re-check the total at these delays (ms) to catch the new donation. */
const POST_DONATE_CHECKS = [0, 6_000, 15_000, 30_000, 60_000];
/** How long after closing the form a rise in the total still counts as "theirs" for the thank-you. */
const THANKS_WINDOW_MS = 3 * 60_000;

/**
 * Fetch the Raisely form page in the background once the page has settled, so the
 * donation form opens without a long "Loading…" (the browser reuses the cached copy).
 */
function prefetchDonationForm() {
  if (!RAISELY_EMBED_URL || document.querySelector("link[data-raisely-prefetch]")) return;
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.href = RAISELY_EMBED_URL;
  link.dataset.raiselyPrefetch = "true";
  document.head.appendChild(link);
}

/** Shell for every Sam's Big Brain Run page: nav, footer, the shared modals and live stats. */
export function CampaignLayout({ children }: { children: ReactNode }) {
  const [donateOpen, setDonateOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [georgieOpen, setGeorgieOpen] = useState(false);
  const [contactTopic, setContactTopic] = useState<ContactTopic | null>(null);
  const [partner, setPartner] = useState<PartnerId | null>(null);
  const [thanksOpen, setThanksOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname, hash } = useLocation();

  const stats = useCampaignStats();
  const statsRef = useRef(stats);
  useEffect(() => {
    statsRef.current = stats;
  });

  /** Total when the form was opened; null if the stats weren't available to compare against. */
  const donateBaseline = useRef<number | null>(null);
  const thanksWatch = useRef<{ baseline: number; until: number } | null>(null);
  const checkTimers = useRef<number[]>([]);

  // Start each page at the top, or at the anchor if the link has one (e.g. /the-run#sponsors).
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      return;
    }
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: "start" });
  }, [pathname, hash]);

  useEffect(() => {
    const id = window.setTimeout(prefetchDonationForm, 2500);
    const timers = checkTimers.current;
    return () => {
      window.clearTimeout(id);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // A new donation arrived soon after this visitor closed the form: thank them.
  useEffect(() => {
    const watch = thanksWatch.current;
    if (!watch) return;
    if (Date.now() > watch.until) {
      thanksWatch.current = null;
      return;
    }
    if (stats.total > watch.baseline) {
      thanksWatch.current = null;
      setThanksOpen(true);
      trackEvent("donation_detected");
    }
  }, [stats.total]);

  const modals = useMemo<CampaignModals>(() => {
    const openDonate = (source?: DonateSource) => {
      const s = statsRef.current;
      donateBaseline.current = !s.isLoading && !s.failed ? s.total : null;
      trackEvent("donate_open", {
        location: typeof source === "string" ? source : "unspecified",
        page: window.location.pathname,
      });
      setThanksOpen(false);
      setDonateOpen(true);
    };
    return {
      openDonate,
      openContact: (topic = "general") => setContactTopic(topic),
      openStory: () => {
        trackEvent("story_open", { story: "sam" });
        setStoryOpen(true);
      },
      openGeorgie: () => {
        trackEvent("story_open", { story: "georgie" });
        setGeorgieOpen(true);
      },
      openPartner: (id) => {
        trackEvent("partner_open", { partner: id });
        setPartner(id);
      },
    };
  }, []);

  const closeDonate = () => {
    setDonateOpen(false);
    const baseline = donateBaseline.current;
    if (baseline === null) return;
    thanksWatch.current = { baseline, until: Date.now() + THANKS_WINDOW_MS };
    checkTimers.current.forEach((t) => window.clearTimeout(t));
    checkTimers.current = POST_DONATE_CHECKS.map((ms) => window.setTimeout(() => statsRef.current.refresh(), ms));
  };

  return (
    <CampaignModalsContext.Provider value={modals}>
      <CampaignStatsContext.Provider value={stats}>
        <div className="bbr">
          <a className="bbr-skip" href="#bbr-main">
            Skip to content
          </a>

          <header className="bbr-header">
            <nav className="bbr-header-inner" aria-label="Main">
              <Link className="bbr-brand" to={ROUTES.samsBigBrainRun}>
                <img src={badge} alt="" width={40} height={40} />
                <span>
                  <span className="bbr-brand-accent">Sam&apos;s</span> Big Brain Run
                </span>
              </Link>

              <button
                className="bbr-menu-toggle"
                type="button"
                aria-expanded={menuOpen}
                aria-controls="bbr-nav-links"
                onClick={() => setMenuOpen((v) => !v)}
              >
                {menuOpen ? <FiX size={22} aria-hidden="true" /> : <FiMenu size={22} aria-hidden="true" />}
                <span className="bbr-visually-hidden">Menu</span>
              </button>

              <div id="bbr-nav-links" className={`bbr-nav-links${menuOpen ? " open" : ""}`}>
                {NAV_LINKS.map((link) => (
                  <NavLink key={link.to} to={link.to} className="bbr-nav-link" onClick={() => setMenuOpen(false)}>
                    {link.label}
                  </NavLink>
                ))}
                <button
                  className="bbr-btn bbr-btn--sm"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    modals.openDonate("header");
                  }}
                >
                  Back Sam
                </button>
              </div>
            </nav>
          </header>

          <main id="bbr-main">{children}</main>

          <footer className="bbr-site-footer" data-hides-donate-bar>
            <div className="bbr-site-footer-top">
              <NoBrainer size="md" tone="light" />
              {/* Mobile only: on desktop the header's "Back Sam" is always in view, so this would be one too many. */}
              <button
                className="bbr-btn bbr-site-footer-donate"
                type="button"
                onClick={() => modals.openDonate("footer")}
              >
                Back Sam — donate
              </button>
            </div>

            <div className="bbr-site-footer-grid">
              <div>
                <h2>Follow Sam</h2>
                {LIVE_TRACKING_ON && <Link to={ROUTES.follow}>Live Tracking</Link>}
                {BBR_SOCIAL.map((s) => (
                  <a key={s.platform} href={s.href} target="_blank" rel="noopener noreferrer">
                    {s.platform === "instagram" ? <FiInstagram aria-hidden="true" /> : <FiFacebook aria-hidden="true" />}{" "}
                    {s.handle}
                  </a>
                ))}
                {!LIVE_TRACKING_ON && <Link to={ROUTES.follow}>Ways to get involved</Link>}
              </div>
              <div>
                <h2>The Run</h2>
                <Link to={ROUTES.theRun + "#route"}>Route</Link>
                <Link to={ROUTES.theRun + "#documentary"}>Documentary</Link>
                {SHOW_CREW && <Link to={ROUTES.theRun + "#crew"}>Crew</Link>}
                <Link to={ROUTES.theRun + "#sponsors"}>Sponsors</Link>
              </div>
              <div>
                <h2>Where donations go</h2>
                <span>{BBR_MONEY_LINE}</span>
                <button type="button" className="bbr-link-button" onClick={() => modals.openPartner("nanos")}>
                  NANOS: NZ Aotearoa Neuro-Oncology Society
                </button>
                <button type="button" className="bbr-link-button" onClick={() => modals.openPartner("bts")}>
                  Funds managed by Brain Tumour Support NZ
                </button>
                {SPLIT_DONATIONS_ON && <span>The campaign: crew, documentary, fuel and the road</span>}
                <Link to={ROUTES.faq}>FAQ</Link>
              </div>
              <div>
                <h2>Contact</h2>
                <button type="button" className="bbr-link-button" onClick={() => modals.openContact("general")}>
                  Get in touch
                </button>
                <button type="button" className="bbr-link-button" onClick={() => modals.openContact("media")}>
                  Media enquiries
                </button>
                <span>Payments powered by Raisely</span>
              </div>
            </div>

            <div className="bbr-site-footer-legal">
              <span>
                © {new Date().getFullYear()} {BBR_SITE_OWNER.name}
                {GA_MEASUREMENT_ID && (
                  <>
                    {" · "}
                    <button type="button" className="bbr-link-button" onClick={openCookieSettings}>
                      Cookie settings
                    </button>
                  </>
                )}
              </span>
              <span>
                This site is owned and operated by {BBR_SITE_OWNER.name}, which is responsible for the personal
                information collected through it
                {BBR_SITE_OWNER.nzbn ? ` (NZBN ${BBR_SITE_OWNER.nzbn})` : ""}.
              </span>
            </div>
          </footer>

          <MobileDonateBar suppressed={thanksOpen} />
          <ThanksToast open={thanksOpen} onClose={() => setThanksOpen(false)} />

          <DonationModal isOpen={donateOpen} onClose={closeDonate} />
          <StoryModal
            isOpen={storyOpen}
            onClose={() => setStoryOpen(false)}
            onDonate={() => {
              setStoryOpen(false);
              modals.openDonate("sams_story");
            }}
            onReadGeorgie={() => {
              setStoryOpen(false);
              modals.openGeorgie();
            }}
          />
          <GeorgieModal
            isOpen={georgieOpen}
            onClose={() => setGeorgieOpen(false)}
            onDonate={() => {
              setGeorgieOpen(false);
              modals.openDonate("georgies_story");
            }}
          />
          <PartnerModal
            partner={partner}
            onClose={() => setPartner(null)}
            onDonate={() => modals.openDonate(`partner_${partner ?? ""}`)}
          />
          <ContactModal
            isOpen={contactTopic !== null}
            topic={contactTopic ?? "general"}
            onClose={() => setContactTopic(null)}
          />
        </div>
      </CampaignStatsContext.Provider>
    </CampaignModalsContext.Provider>
  );
}
