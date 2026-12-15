import { useEffect, useRef } from "react";
import { FiX } from "react-icons/fi";
import { ShareButtons } from "./ShareButtons";
import "./ThanksToast.css";

/**
 * Shown when a new donation lands shortly after the visitor closed the donation form:
 * thanks them and asks them to share, which is the next most useful thing they can do.
 */
export function ThanksToast({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div ref={ref} className="bbr-thanks" role="status" tabIndex={-1} aria-labelledby="bbr-thanks-title">
      <button className="bbr-thanks-close" type="button" onClick={onClose} aria-label="Close">
        <FiX size={18} aria-hidden="true" />
      </button>
      <p id="bbr-thanks-title" className="bbr-thanks-title">
        Thank you for backing Sam!
      </p>
      <p className="bbr-thanks-text">
        One more thing that really helps: share the run with a few people who&apos;d back him too.
      </p>
      <ShareButtons location="thanks" tone="dark" />
    </div>
  );
}
