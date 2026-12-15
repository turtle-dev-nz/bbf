import { Link } from "react-router-dom";
import { ROUTES } from "../../../app/routes";
import { useCampaignModals } from "../context/campaignModals";
import { BBR_NANOS_INTRO, BBR_PARTNERS } from "../data/content";
import "./NanosSection.css";

/** Who the run supports and why. Sits high on the donate page so NANOS is introduced early. */
export function NanosSection() {
  const { openPartner } = useCampaignModals();
  const { name, logoSrc } = BBR_PARTNERS.nanos;

  return (
    <section className="bbr-section" aria-labelledby="bbr-nanos-title">
      <div className="bbr-wrap">
        <div className="bbr-nanos">
          <div className="bbr-nanos-brand">
            <img src={logoSrc} alt="NANOS logo" loading="lazy" />
            {/* Non-breaking hyphen, so "Neuro-Oncology" stays on one line. */}
            <p>{name.replace("-", "\u2011")}</p>
          </div>
          <div className="bbr-nanos-copy bbr-stack">
            <p className="bbr-eyebrow">Who you're helping</p>
            <h2 id="bbr-nanos-title" className="bbr-h3">
              {BBR_NANOS_INTRO.heading}
            </h2>
            {BBR_NANOS_INTRO.paragraphs.map((p) => (
              <p className="bbr-body" key={p}>
                {p}
              </p>
            ))}
            <div className="bbr-nanos-links">
              <Link className="bbr-text-link" to={ROUTES.registry}>
                More about the registry <span className="bbr-arrow" aria-hidden="true">→</span>
              </Link>
              <button className="bbr-text-link" type="button" onClick={() => openPartner("nanos")}>
                Who are NANOS? <span className="bbr-arrow" aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
