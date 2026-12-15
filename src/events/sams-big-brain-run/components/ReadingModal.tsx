import { useRef, type ReactNode, type UIEvent } from "react";
import { FiX } from "react-icons/fi";
import { useModalBehaviour } from "../hooks/useModalBehaviour";
import "./ReadingModal.css";

interface ReadingModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Shown in the top bar, and used as the dialog's accessible name. */
  label: string;
  children: ReactNode;
}

/**
 * Shell for long reads (Sam's story, Georgie's story). Full screen on phones; a tall centred
 * panel over a dimmed page on larger screens. Text sits in a ~65-character column so long
 * passages stay comfortable to read, and a thin bar in the header shows how far through you are.
 *
 * Rendered inside .bbr (not portalled) so it picks up the campaign's CSS variables.
 */
export function ReadingModal({ isOpen, onClose, label, children }: ReadingModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  useModalBehaviour(isOpen, panelRef, onClose);

  if (!isOpen) return null;

  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    progressRef.current?.style.setProperty("--progress", String(max > 0 ? el.scrollTop / max : 1));
  };

  return (
    <div
      className="bbr-read-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} className="bbr-read-panel" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <div className="bbr-read-bar">
          <span className="bbr-read-label">{label}</span>
          <button className="bbr-read-close" onClick={onClose} type="button" aria-label={`Close ${label}`}>
            <FiX size={16} aria-hidden="true" />
            <span>Close</span>
          </button>
          <span ref={progressRef} className="bbr-read-progress" aria-hidden="true" />
        </div>

        <div className="bbr-read-body" onScroll={onScroll}>
          <div className="bbr-read-content">{children}</div>
        </div>
      </div>
    </div>
  );
}
