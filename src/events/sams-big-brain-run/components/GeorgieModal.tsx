import { ReadingModal } from "./ReadingModal";
import { BBR_GEORGIE } from "../data/content";
import georgieFamily from "../../../assets/campaigns/bigBrainRun/georgie-family.webp";

interface GeorgieModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDonate: () => void;
}

/** Georgie's story, in her own words. */
export function GeorgieModal({ isOpen, onClose, onDonate }: GeorgieModalProps) {
  return (
    <ReadingModal isOpen={isOpen} onClose={onClose} label="Georgie's Story">
      <p className="bbr-read-eyebrow">Georgie&apos;s story</p>
      <h2 className="bbr-read-title">In her own words</h2>

      <p className="bbr-read-note">{BBR_GEORGIE.context}</p>

      <blockquote className="bbr-read-quote">{BBR_GEORGIE.pullQuote}</blockquote>

      <figure className="bbr-read-figure">
        <img src={georgieFamily} alt="Georgie with her family" loading="lazy" />
      </figure>

      <div className="bbr-read-text">
        {BBR_GEORGIE.paragraphs.map((para) => (
          <p key={para}>{para}</p>
        ))}
      </div>

      <blockquote className="bbr-read-quote">{BBR_GEORGIE.secondQuote}</blockquote>

      <div className="bbr-read-aside">
        <p>
          Georgie&apos;s story is why the family started. Sam&apos;s run supports NANOS&apos;s work to develop a brain
          tumour registry here in New Zealand.
        </p>
        <button className="bbr-btn" type="button" onClick={onDonate}>
          No Brainer - Donate
        </button>
      </div>
    </ReadingModal>
  );
}
