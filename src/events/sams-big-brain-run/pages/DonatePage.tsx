import { Link } from "react-router-dom";
import { ROUTES } from "../../../app/routes";
import { CampaignLayout } from "../components/CampaignLayout";
import { SupporterCard } from "../components/SupporterCard";
import { MessagesWall } from "../components/MessagesWall";
import { NoBrainer } from "../components/NoBrainer";
import { Odometer } from "../components/Odometer";
import { NanosSection } from "../sections/NanosSection";
import { StatsGrid } from "../sections/StatsGrid";
import { DonationFlow } from "../sections/DonationFlow";
import { SponsorsSection } from "../sections/SponsorsSection";
import { useCampaignModals } from "../context/campaignModals";
import { useCampaignStatsContext } from "../context/campaignStats";
import { RunCountdown } from "../components/RunCountdown";
import { ShareButtons } from "../components/ShareButtons";
import { usePrefersReducedMotion } from "../hooks/motion";
import { HERO_VIDEO_URL } from "../config";
import {
  BBR_BEHIND_HIM,
  BBR_FACTS,
  BBR_MONEY,
  BBR_REGISTRY_INTRO,
  BBR_REGISTRY_POINTS,
  BBR_WHY_SAM_RUNS,
} from "../data/content";
import samPortrait from "../../../assets/campaigns/bigBrainRun/sam-hero.jpeg";
import samRunning from "../../../assets/campaigns/bigBrainRun/sam-running-hero.webp";
import "./DonatePage.css";

export function DonatePage() {
  return (
    <CampaignLayout>
      <DonateContent />
    </CampaignLayout>
  );
}

function DonateContent() {
  const stats = useCampaignStatsContext();
  const { openDonate, openStory, openGeorgie } = useCampaignModals();
  const km = BBR_FACTS.distanceKm.toLocaleString("en-NZ");
  const reduced = usePrefersReducedMotion();
  const showVideo = Boolean(HERO_VIDEO_URL) && !reduced;

  return (
    <>
      {/* HERO */}
      <section className="bbr-donate-hero">
        <div className="bbr-donate-hero-media" aria-hidden="true">
          {showVideo ? (
            <video src={HERO_VIDEO_URL} poster={samRunning} autoPlay muted loop playsInline preload="metadata" />
          ) : (
            <img src={samRunning} alt="" fetchPriority="high" />
          )}
        </div>
        <div className="bbr-wrap bbr-donate-hero-inner">
          <div className="bbr-donate-hero-copy bbr-stack">
            <RunCountdown />
            <p className="bbr-donate-hero-eyebrow">
              Starts {BBR_FACTS.startDate} · {BBR_FACTS.start} to {BBR_FACTS.finish}
            </p>
            <h1 className="bbr-donate-hero-title">
              One Runner.{" "}
              <span className="bbr-title-second">A whole country behind change.</span>
            </h1>
            <p className="bbr-donate-hero-sub">
              {BBR_FACTS.ultras} ultramarathons in {BBR_FACTS.days} days.
              <br />
              {BBR_MONEY.heroSub}
            </p>
            <p className="bbr-donate-hero-body">
              Sam's running the length of the North Island to change brain cancer in New Zealand from terminal to
              treatable.
            </p>
            <p className="bbr-donate-hero-partner">In partnership with Brain Tumour Support NZ.</p>
          </div>
          <div className="bbr-donate-hero-card" data-hides-donate-bar>
            <SupporterCard stats={stats} />
          </div>
        </div>
      </section>

      {/* WHY SAM RUNS */}
      <section className="bbr-section" aria-labelledby="bbr-why-title">
        <div className="bbr-wrap bbr-split">
          <img className="bbr-why-photo" src={samPortrait} alt="Sam smiling on a hilltop trail at sunset, with hiking poles and a running pack" loading="lazy" />
          <div className="bbr-stack">
            <p className="bbr-eyebrow">Why Sam runs</p>
            <h2 id="bbr-why-title" className="bbr-h2">
              {BBR_WHY_SAM_RUNS.heading}
            </h2>
            {BBR_WHY_SAM_RUNS.paragraphs.map((p) => (
              <p className="bbr-body" key={p}>
                {p}
              </p>
            ))}
            <div className="bbr-actions">
              <button className="bbr-btn bbr-btn--dark" type="button" onClick={openStory}>
                Sam's story <span className="bbr-arrow" aria-hidden="true">→</span>
              </button>
              <button className="bbr-btn bbr-btn--ghost" type="button" onClick={openGeorgie}>
                Georgie's story <span className="bbr-arrow" aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* NUMBERS */}
      <section className="bbr-section--tight bbr-section--rule">
        <div className="bbr-wrap bbr-numbers">
          <div className="bbr-stat">
            <Odometer className="bbr-stat-value" value={String(BBR_FACTS.ultras)} />
            <p className="bbr-stat-label">ultramarathons</p>
          </div>
          <div className="bbr-stat">
            <Odometer className="bbr-stat-value" value={String(BBR_FACTS.days)} />
            <p className="bbr-stat-label">consecutive days</p>
          </div>
          <div className="bbr-stat">
            <Odometer className="bbr-stat-value" value={`~${km}`} />
            <p className="bbr-stat-label">kilometres</p>
          </div>
          <div className="bbr-stat">
            <Odometer className="bbr-stat-value" value={BBR_BEHIND_HIM.value} />
            <p className="bbr-stat-label">{BBR_BEHIND_HIM.label}</p>
          </div>
        </div>
      </section>

      <NanosSection />

      {/* WHY IT MATTERS */}
      <section className="bbr-section bbr-section--mid" aria-labelledby="bbr-matters-title">
        <div className="bbr-wrap bbr-stack bbr-stack--lg">
          <div className="bbr-stack">
            <p className="bbr-eyebrow">Why it matters</p>
            <h2 id="bbr-matters-title" className="bbr-h2">
              Brain tumours can affect anyone, at any age.
            </h2>
          </div>
          <StatsGrid />

          <div className="bbr-registry-panel">
            <div className="bbr-stack">
              <h3 className="bbr-h3">What your donation helps build</h3>
              <p className="bbr-body">{BBR_REGISTRY_INTRO}</p>
              <Link className="bbr-text-link" to={ROUTES.registry}>
                More about the registry <span className="bbr-arrow" aria-hidden="true">→</span>
              </Link>
            </div>
            <ul className="bbr-registry-points">
              {BBR_REGISTRY_POINTS.map((pt) => (
                <li key={pt.title}>
                  <strong>{pt.title}</strong> {pt.body}
                </li>
              ))}
            </ul>
          </div>

          <DonationFlow title="How your donation gets there" />
        </div>
      </section>

      <MessagesWall messages={stats.recent} />

      {/* TAGLINE BAND + FINAL ASK */}
      <section className="bbr-tagline-band" aria-labelledby="bbr-final-title" data-hides-donate-bar>
        <div className="bbr-wrap bbr-stack bbr-center">
          <NoBrainer size="lg" as="h2" reveal />
          <p id="bbr-final-title">
            Sam's running about {km} km. All you have to do is back him. {BBR_MONEY.finalAsk}
          </p>
          <div className="bbr-actions" style={{ justifyContent: "center" }}>
            <button
              className="bbr-btn bbr-btn--white bbr-btn--lg"
              type="button"
              onClick={() => openDonate("final_cta")}
            >
              No Brainer - Donate
            </button>
          </div>
          <div className="bbr-final-share">
            <p>Can&apos;t give right now? Sharing helps just as much.</p>
            <ShareButtons location="final_cta" tone="dark" />
          </div>
          <Link className="bbr-final-faq" to={ROUTES.faq}>
            Questions about your donation? Read the FAQ
          </Link>
        </div>
      </section>

      <SponsorsSection />
    </>
  );
}
