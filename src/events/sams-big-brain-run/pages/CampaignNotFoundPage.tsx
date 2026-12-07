import { Link } from "react-router-dom";
import { ROUTES } from "../../../app/routes";
import { CampaignLayout } from "../components/CampaignLayout";

/** Any unknown /sams-big-brain-run/... address: say so, and point the way back. */
export function CampaignNotFoundPage() {
  return (
    <CampaignLayout>
      <section className="bbr-page-hero">
        <div className="bbr-wrap bbr-wrap--narrow bbr-stack">
          <p className="bbr-eyebrow">Page not found</p>
          <h1 className="bbr-h1">Wrong turn.</h1>
          <p className="bbr-lead">
            We couldn&apos;t find that page. It may have moved, or the link might have a typo. Sam&apos;s still on
            course, though.
          </p>
          <div className="bbr-actions">
            <Link className="bbr-btn bbr-btn--white" to={ROUTES.samsBigBrainRun}>
              Back to Sam&apos;s run
            </Link>
            <Link className="bbr-btn bbr-btn--ghost" to={ROUTES.faq}>
              Read the FAQ
            </Link>
          </div>
        </div>
      </section>
    </CampaignLayout>
  );
}
