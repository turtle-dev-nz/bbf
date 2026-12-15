import { FiInfo, FiLock } from "react-icons/fi";
import { BBR_DONATION_ROUTES, BBR_FLOW_START, BBR_PARTNERS, type FlowStep } from "../data/content";
import { useCampaignModals } from "../context/campaignModals";
import "./DonationFlow.css";

interface DonationFlowProps {
  /** "light" sits on cream/white sections, "dark" on the ink panels. */
  tone?: "light" | "dark";
  /** Optional heading; omit when the surrounding section already has one. */
  title?: string;
}

/**
 * Who handles a donation. One route: Raisely → Brain Tumour Support NZ → NANOS, in a row.
 * Two routes (SPLIT_DONATIONS_ON): Raisely on top, then "Give to NANOS" and "Help fund the
 * campaign" side by side (stacked on phones).
 */
export function DonationFlow({ tone = "light", title }: DonationFlowProps) {
  const routes = BBR_DONATION_ROUTES;

  return (
    <div className={`bbr-flow bbr-flow--${tone}`}>
      {title && <h3 className="bbr-flow-title">{title}</h3>}

      {routes.length === 1 ? (
        <ol className="bbr-flow-steps bbr-flow-steps--row">
          {[BBR_FLOW_START, ...routes[0].steps].map((step) => (
            <Step key={step.id} step={step} />
          ))}
        </ol>
      ) : (
        <div className="bbr-flow-split">
          <ol className="bbr-flow-steps">
            <Step step={BBR_FLOW_START} />
          </ol>
          <p className="bbr-flow-choice">
            <span aria-hidden="true">↓</span> You choose where it goes: one, the other, or split between both
          </p>
          <div className="bbr-flow-routes">
            {routes.map((route) => (
              <section className="bbr-flow-route" key={route.id} aria-label={route.label}>
                <p className="bbr-flow-route-label">{route.label}</p>
                <ol className="bbr-flow-steps bbr-flow-steps--column">
                  {route.steps.map((step) => (
                    <Step key={step.id} step={step} />
                  ))}
                </ol>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Step({ step }: { step: FlowStep }) {
  const { openPartner } = useCampaignModals();
  const partner = step.partner ? BBR_PARTNERS[step.partner] : undefined;
  const logo = partner?.logoSrc ?? step.logoSrc;

  return (
    <li className="bbr-flow-step">
      <span className="bbr-flow-mark" aria-hidden="true">
        {logo ? <img src={logo} alt="" /> : <FiLock size={22} />}
      </span>
      <span className="bbr-flow-text">
        <span className="bbr-flow-name">{step.name}</span>
        <span className="bbr-flow-role">{step.role}</span>
        {step.partner && partner && (
          <button className="bbr-flow-more" type="button" onClick={() => openPartner(step.partner!)}>
            <FiInfo aria-hidden="true" /> About {partner.shortName}
          </button>
        )}
      </span>
    </li>
  );
}
