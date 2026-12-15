import { FiArrowUpRight } from "react-icons/fi";
import { Modal } from "./Modal";
import { BBR_PARTNERS, type PartnerId } from "../data/content";
import "./PartnerModal.css";

interface PartnerModalProps {
  partner: PartnerId | null;
  onClose: () => void;
  onDonate: () => void;
}

/** About NANOS / Brain Tumour Support NZ, so visitors don't have to leave Sam's page to find out. */
export function PartnerModal({ partner, onClose, onDonate }: PartnerModalProps) {
  const p = partner ? BBR_PARTNERS[partner] : null;

  return (
    <Modal isOpen={p !== null} onClose={onClose} title={p?.shortName ?? ""}>
      {p && (
        <div className="bbr-partner">
          <div className="bbr-partner-head">
            <img className="bbr-partner-logo" src={p.logoSrc} alt="" />
            <p className="bbr-partner-name">{p.name}</p>
          </div>

          {p.about.map((para) => (
            <p key={para}>{para}</p>
          ))}

          <div className="bbr-partner-role">
            <span>In Sam&apos;s run</span>
            <p>{p.role}</p>
          </div>

          <div className="bbr-partner-actions">
            <button
              className="bbr-partner-donate"
              type="button"
              onClick={() => {
                onClose();
                onDonate();
              }}
            >
              No Brainer - Donate
            </button>
            <a className="bbr-partner-link" href={p.href} target="_blank" rel="noopener noreferrer">
              Visit {p.hrefLabel} <FiArrowUpRight aria-hidden="true" />
            </a>
          </div>
        </div>
      )}
    </Modal>
  );
}
