import { openCookieSettings } from "../../analytics/consent";
import { GA_MEASUREMENT_ID } from "../../analytics/ga";
import "./SiteLayout.css";

export function SiteFooter() {
  return (
    <footer className="site-global-footer">
      <div className="container site-global-footer__inner">
        <span>© {new Date().getFullYear()} Big Brain Foundation Ltd</span>
        {GA_MEASUREMENT_ID && (
          <button className="site-global-footer__contact site-global-footer__button" type="button" onClick={openCookieSettings}>
            Cookie settings
          </button>
        )}
        <a className="site-global-footer__contact" href="mailto:hello@bigbrainfoundation.org">
          hello@bigbrainfoundation.org
        </a>
      </div>
    </footer>
  );
}
