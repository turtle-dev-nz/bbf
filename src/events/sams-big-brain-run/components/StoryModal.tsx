import { FiArrowRight } from "react-icons/fi";
import { ReadingModal } from "./ReadingModal";
import { BBR_STORY } from "../data/content";

interface StoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDonate: () => void;
  onReadGeorgie: () => void;
}

/** Sam's story, in his own words. */
export function StoryModal({ isOpen, onClose, onDonate, onReadGeorgie }: StoryModalProps) {
  return (
    <ReadingModal isOpen={isOpen} onClose={onClose} label="Sam's Story">
      <p className="bbr-read-eyebrow">The story</p>
      <h2 className="bbr-read-title">Why I run</h2>
      <blockquote className="bbr-read-quote">{BBR_STORY.pullQuote}</blockquote>

      <div className="bbr-read-text">
        {BBR_STORY.paragraphs.map((para) => (
          <p key={para}>{para}</p>
        ))}
      </div>

      <div className="bbr-read-aside">
        <p>This run is inspired by Sam&apos;s cousin Georgie, who was diagnosed with glioblastoma in 2023.</p>
        <button className="bbr-read-link" type="button" onClick={onReadGeorgie}>
          Read Georgie&apos;s story <FiArrowRight aria-hidden="true" />
        </button>
      </div>

      <div className="bbr-read-footer">
        <button className="bbr-btn bbr-btn--lg" type="button" onClick={onDonate}>
          No Brainer - Donate
        </button>
      </div>
    </ReadingModal>
  );
}
