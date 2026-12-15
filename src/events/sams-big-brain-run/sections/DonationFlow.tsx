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
 * Who handles a donation. One route: Raisely → NANOS, side by side.
 * Two routes (SPLIT_DONATIONS_ON): Raisely on top, then an arrow that forks to "Give to NANOS" and
 * "Help fund the campaign" side by side. On phones the routes stack, and the arrow runs down the
 * left edge and turns into each one.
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
          <ol className="bbr-flow-steps bbr-flow-start">
            <Step step={BBR_FLOW_START} />
          </ol>
          <div className="bbr-flow-choice">
            <span className="bbr-flow-branch bbr-flow-branch--left" aria-hidden="true" />
            <span className="bbr-flow-branch bbr-flow-branch--right" aria-hidden="true" />
            <p>You choose where it goes: one, the other, or split between both</p>
          </div>
          <div className="bbr-flow-routes">
            {routes.map((route) => (
              <section className="bbr-flow-route" key={route.id} aria-label={route.label}>
                <span className="bbr-flow-head" aria-hidden="true">
                  <svg viewBox="0 0 24 14">
                    <path d="M3 2 L12 11 L21 2" />
                  </svg>
                </span>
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
  const beside = step.inPartnershipWith;
  if (!beside) {
    return (
      <li className="bbr-flow-step">
        <StepBody step={step} />
      </li>
    );
  }
  return (
    <li className="bbr-flow-step bbr-flow-step--pair">
      <div className="bbr-flow-half">
        <StepBody step={step} />
      </div>
      <div className="bbr-flow-half">
        <StepBody
          step={{ id: beside, name: BBR_PARTNERS[beside].name, role: "In partnership with", partner: beside }}
          roleFirst
        />
      </div>
    </li>
  );
}

function StepBody({ step, roleFirst = false }: { step: FlowStep; roleFirst?: boolean }) {
  const { openPartner } = useCampaignModals();
  const partner = step.partner ? BBR_PARTNERS[step.partner] : undefined;
  const logo = partner?.logoSrc ?? step.logoSrc;
  const role = <span className="bbr-flow-role">{step.role}</span>;

  return (
    <>
      <span className="bbr-flow-mark" aria-hidden="true">
        {logo ? <img src={logo} alt="" /> : <FiLock size={22} />}
      </span>
      <span className="bbr-flow-text">
        {roleFirst && role}
        <span className="bbr-flow-name">{step.name}</span>
        {!roleFirst && role}
        {step.partner && partner && (
          <button className="bbr-flow-more" type="button" onClick={() => openPartner(step.partner!)}>
            <FiInfo aria-hidden="true" /> About {partner.shortName}
          </button>
        )}
      </span>
    </>
  );
}
