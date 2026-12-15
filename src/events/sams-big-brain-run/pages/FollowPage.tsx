import { useMemo } from "react";
import { FiFacebook, FiInstagram } from "react-icons/fi";
import { CampaignLayout } from "../components/CampaignLayout";
import { useCampaignModals } from "../context/campaignModals";
import { BBR_FACTS, BBR_SOCIAL } from "../data/content";
import { RunCountdown } from "../components/RunCountdown";
import { ShareButtons } from "../components/ShareButtons";
import { LIVE_DATA_URL, PEOPLE_WITH_IDEAS_URL } from "../config";
import { emptySnapshot, formatNzTime, mockSnapshot, summarise, type LiveSummary } from "../live/liveData";
import { useLiveSnapshot } from "../live/useLiveSnapshot";
import { useSimulatedSnapshot } from "../live/useSimulatedSnapshot";
import { RunMap } from "../map/RunMap";
import "./FollowPage.css";

/**
 * The public tracking page: the run map and three headline figures, all from the same summary.
 * With no LIVE_DATA_URL it shows the planned route only (never mock data in production).
 * On dev and staging builds, add ?mockDay=12 (and &mockLive=0 for "between sessions") to preview.
 * The live preview moves (Sam advances, telemetry changes); add &mockSim=0 to hold it still.
 */
export function FollowPage() {
  return (
    <CampaignLayout>
      <FollowContent />
    </CampaignLayout>
  );
}

/** Preview switch for dev and staging builds only: ?mockDay=0..25 */
function previewDay(): number | null {
  if (import.meta.env.MODE === "production") return null;
  const raw = new URLSearchParams(window.location.search).get("mockDay");
  const day = raw === null ? NaN : Number(raw);
  return Number.isInteger(day) && day >= 0 && day <= BBR_FACTS.days ? day : null;
}

function useFollowSummary() {
  const preview = previewDay();
  const params = new URLSearchParams(window.location.search);
  const mockLive = params.get("mockLive") !== "0";
  // Preview only: the live mock moves (Sam advances, telemetry changes). &mockSim=0 holds it still.
  const simulate = preview !== null && mockLive && params.get("mockSim") !== "0";
  const { snapshot: remote, error } = useLiveSnapshot(preview === null ? LIVE_DATA_URL : "");
  const base = useMemo(() => {
    if (preview !== null) return mockSnapshot(preview, { live: mockLive });
    return LIVE_DATA_URL ? remote : emptySnapshot();
  }, [preview, mockLive, remote]);
  const snapshot = useSimulatedSnapshot(base, simulate);
  const summary = useMemo(() => (snapshot ? summarise(snapshot) : null), [snapshot]);
  return { summary, error, isPreview: preview !== null };
}

function heroCopy(summary: LiveSummary | null): { title: string; lead: string } {
  switch (summary?.state) {
    case "live":
      return {
        title: `Sam is on day ${summary.dayNumber} of ${BBR_FACTS.days}.`,
        lead: "The map shows how far he's come along the planned route and where he's headed next. His position is delayed for safety.",
      };
    case "between":
      return {
        title: `Day ${summary.dayNumber} of ${BBR_FACTS.days} is done.`,
        lead: "Sam is between sessions. The map shows how far he's come along the planned route and what's next.",
      };
    case "after":
      return {
        title: "Sam has finished the run.",
        lead: `${BBR_FACTS.start} to ${BBR_FACTS.finish} in ${BBR_FACTS.days} days. The map shows the whole route.`,
      };
    default:
      return {
        title: `Live tracking starts ${BBR_FACTS.startDate}.`,
        lead: `When Sam sets off from ${BBR_FACTS.start}, this page will show where he is, how far he's come and where he's headed next. Until then, explore the planned route and follow the build-up on social.`,
      };
  }
}

function FollowContent() {
  const { openContact, openDonate } = useCampaignModals();
  const { summary, error, isPreview } = useFollowSummary();
  const { title, lead } = heroCopy(summary);
  const started = !!summary && summary.state !== "before";
  const totalKm = BBR_FACTS.distanceKm.toLocaleString("en-NZ");

  const dayText = !summary
    ? "Loading…"
    : summary.state === "live"
      ? `Day ${summary.dayNumber} of ${BBR_FACTS.days}`
      : summary.state === "between"
        ? `Day ${summary.dayNumber} of ${BBR_FACTS.days} done`
        : summary.state === "after"
          ? "Run complete"
          : `Day - of ${BBR_FACTS.days}`;
  const nextTown = started && summary.state !== "after" ? summary.nextTown : undefined;

  return (
    <>
      <section className="bbr-page-hero">
        <div className="bbr-wrap bbr-stack bbr-stack--lg">
          <div className="bbr-stack">
            <RunCountdown />
            <p className="bbr-eyebrow">Follow Sam</p>
            <h1 className="bbr-h1">{title}</h1>
            <p className="bbr-lead">{lead}</p>
          </div>
          <div className="bbr-follow-live">
            <RunMap id="follow" summary={summary} className="bbr-follow-map" badge={isPreview ? "Preview data" : undefined} />
            <div className="bbr-follow-stats">
              <div className="bbr-card bbr-card--dark">
                <span className="bbr-follow-stat-label">Today</span>
                <span className="bbr-follow-stat-value">{dayText}</span>
              </div>
              <div className="bbr-card bbr-card--dark">
                <span className="bbr-follow-stat-label">Distance so far</span>
                <span className="bbr-follow-stat-value">
                  {started ? Math.round(summary.kmDone).toLocaleString("en-NZ") : "-"} / {totalKm} km
                </span>
              </div>
              <div className="bbr-card bbr-card--dark">
                <span className="bbr-follow-stat-label">Next town</span>
                <span className="bbr-follow-stat-value">
                  {nextTown ? nextTown.name : summary?.state === "after" ? "Finished" : "-"}
                </span>
                {nextTown && (
                  <span className="bbr-follow-stat-note">About {Math.round(nextTown.kmToGo)} km to go</span>
                )}
              </div>
              {summary?.live && (
                <p className="bbr-follow-delay">
                  Position as of {formatNzTime(summary.live.asOf)} NZ time (delayed for safety)
                </p>
              )}
              {error && (
                <p className="bbr-follow-delay" role="status">
                  Live updates aren't loading right now. {summary ? "Showing the latest we have." : ""}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="bbr-section" aria-labelledby="bbr-social-title">
        <div className="bbr-wrap bbr-split">
          <div className="bbr-stack">
            <h2 id="bbr-social-title" className="bbr-h2">
              Follow the build-up
            </h2>
            <p className="bbr-body bbr-muted">Training, preparation and behind the scenes with the family and crew.</p>
          </div>
          <div className="bbr-follow-socials">
            {BBR_SOCIAL.map((s) => (
              <a key={s.platform} className="bbr-follow-social" href={s.href} target="_blank" rel="noopener noreferrer">
                {s.platform === "instagram" ? (
                  <FiInstagram size={26} aria-hidden="true" />
                ) : (
                  <FiFacebook size={26} aria-hidden="true" />
                )}
                <span>
                  <span className="bbr-follow-social-platform">{s.platform}</span>
                  <span className="bbr-follow-social-handle">{s.handle}</span>
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="bbr-section bbr-section--mid" aria-labelledby="bbr-help-title">
        <div className="bbr-wrap bbr-stack bbr-stack--lg">
          <h2 id="bbr-help-title" className="bbr-h2">
            Ways to get involved
          </h2>
          <div className="bbr-grid">
            <div className="bbr-card bbr-follow-way">
              <h3>Cheer from the roadside</h3>
              <p>Once the run starts, check this page to see when Sam's coming through your town.</p>
            </div>
            <div className="bbr-card bbr-follow-way">
              <h3>Be at the finish</h3>
              <p>Sam finishes in {BBR_FACTS.finish}. Finish-line details will be posted here closer to the time.</p>
            </div>
            <div className="bbr-card bbr-follow-way">
              <h3>Help the crew</h3>
              <p>A bed, a meal, a physio session or a washing machine along the route.</p>
              <button className="bbr-text-link bbr-follow-way-btn" type="button" onClick={() => openContact("host")}>
                Offer help <span className="bbr-arrow" aria-hidden="true">→</span>
              </button>
            </div>
            <div className="bbr-card bbr-follow-way">
              <h3>Spread the word</h3>
              <p>Send the run to a few people who&apos;d back Sam. It&apos;s the quickest way to help.</p>
              <ShareButtons location="follow_page" />
            </div>
          </div>
        </div>
      </section>

      <section className="bbr-section--tight">
        <div className="bbr-wrap bbr-follow-cta">
          <div className="bbr-stack">
            <h2 className="bbr-h3">Questions or media enquiries?</h2>
            <div className="bbr-actions">
              <button className="bbr-btn bbr-btn--ghost bbr-btn--sm" type="button" onClick={() => openContact("general")}>
                Get in touch
              </button>
              <a
                className="bbr-btn bbr-btn--ghost bbr-btn--sm"
                href={PEOPLE_WITH_IDEAS_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Media by People With Ideas
              </a>
            </div>
          </div>
          <div className="bbr-follow-donate">
            <p className="bbr-h3">Can't make it out there?</p>
            <button className="bbr-btn" type="button" onClick={openDonate}>
              Back Sam with a donation
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
