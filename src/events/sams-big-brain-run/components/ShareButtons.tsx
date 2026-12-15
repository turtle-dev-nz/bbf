import { useState } from "react";
import { FiCheck, FiFacebook, FiLink, FiMail, FiShare2 } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
import { ROUTES } from "../../../app/routes";
import { SITE_URL } from "../../../app/site";
import { trackEvent } from "../../../analytics/ga";
import { BBR_FACTS } from "../data/content";
import "./ShareButtons.css";

const SHARE_URL = `${SITE_URL}${ROUTES.samsBigBrainRun}`;
const SHARE_TITLE = "Sam's Big Brain Run";
const SHARE_TEXT = `Sam's running ${BBR_FACTS.ultras} ultramarathons in ${BBR_FACTS.days} days, ${BBR_FACTS.start} to ${BBR_FACTS.finish}, for brain cancer research in New Zealand. Back him:`;

interface ShareButtonsProps {
  /** Where it sits, for analytics ("final_cta", "thanks", ...). */
  location: string;
  /** "light" on cream/white, "dark" on ink/accent backgrounds. */
  tone?: "light" | "dark";
}

/**
 * One "Share" button that opens the phone's own share sheet (WhatsApp, Messages, Instagram...).
 * Where that isn't available (most desktop browsers), direct links plus copy-link instead.
 */
export function ShareButtons({ location, tone = "light" }: ShareButtonsProps) {
  const [copied, setCopied] = useState(false);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const nativeShare = async () => {
    try {
      await navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url: SHARE_URL });
      trackEvent("share", { method: "native", location });
    } catch {
      // Dismissed the share sheet: nothing to do.
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SHARE_URL);
      setCopied(true);
      trackEvent("share", { method: "copy_link", location });
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy this link:", SHARE_URL);
    }
  };

  const encodedUrl = encodeURIComponent(SHARE_URL);
  const links = [
    {
      method: "whatsapp",
      label: "WhatsApp",
      icon: <FaWhatsapp aria-hidden="true" />,
      href: `https://wa.me/?text=${encodeURIComponent(`${SHARE_TEXT} ${SHARE_URL}`)}`,
    },
    {
      method: "facebook",
      label: "Facebook",
      icon: <FiFacebook aria-hidden="true" />,
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    },
    {
      method: "email",
      label: "Email",
      icon: <FiMail aria-hidden="true" />,
      href: `mailto:?subject=${encodeURIComponent(SHARE_TITLE)}&body=${encodeURIComponent(`${SHARE_TEXT}\n\n${SHARE_URL}`)}`,
    },
  ];

  return (
    <div className={`bbr-share bbr-share--${tone}`}>
      {canNativeShare ? (
        <button className="bbr-share-btn bbr-share-btn--main" type="button" onClick={nativeShare}>
          <FiShare2 aria-hidden="true" /> Share Sam&apos;s run
        </button>
      ) : (
        links.map((l) => (
          <a
            key={l.method}
            className="bbr-share-btn"
            href={l.href}
            target={l.method === "email" ? undefined : "_blank"}
            rel="noopener noreferrer"
            onClick={() => trackEvent("share", { method: l.method, location })}
          >
            {l.icon} {l.label}
          </a>
        ))
      )}
      <button className="bbr-share-btn" type="button" onClick={copy} aria-live="polite">
        {copied ? <FiCheck aria-hidden="true" /> : <FiLink aria-hidden="true" />} {copied ? "Link copied" : "Copy link"}
      </button>
    </div>
  );
}
