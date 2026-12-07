import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FiX } from "react-icons/fi";
import { useModalBehaviour } from "../hooks/useModalBehaviour";
import "./Modal.css";

type ModalVariant = "dialog" | "sheet";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  /** "dialog": centred card. "sheet": full screen on phones, tall centred panel on desktop. */
  variant?: ModalVariant;
  /** Remove body padding, e.g. for an iframe that should fill the panel. */
  flush?: boolean;
  children: ReactNode;
}

/**
 * Accessible modal shell: portal, Esc to close, click-outside, focus trap,
 * focus restore and body scroll lock.
 */
export function Modal({ isOpen, onClose, title, variant = "dialog", flush = false, children }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useModalBehaviour(isOpen, panelRef, onClose);

  if (!isOpen) return null;

  return createPortal(
    <div
      className={`bbr-modal-backdrop bbr-modal-backdrop--${variant}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`bbr-modal-panel bbr-modal-panel--${variant}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="bbr-modal-head">
          <h2 id={titleId} className="bbr-modal-heading">
            {title}
          </h2>
          <button className="bbr-modal-x" type="button" onClick={onClose} aria-label="Close">
            <FiX size={20} aria-hidden="true" />
          </button>
        </div>
        <div className={`bbr-modal-content${flush ? " bbr-modal-content--flush" : ""}`}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
