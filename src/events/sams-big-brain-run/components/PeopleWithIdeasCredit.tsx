import pwiLogo from "../../../assets/campaigns/bigBrainRun/sponsors/people-with-ideas-logo.webp";
import { PEOPLE_WITH_IDEAS_URL } from "../config";
import "./PeopleWithIdeasCredit.css";

interface PeopleWithIdeasCreditProps {
  /** The words before the logo, e.g. "Media by". Screen readers hear it followed by "People With Ideas". */
  label: string;
  /** "light" on cream/white, "dark" on ink backgrounds (the logo is shown white). */
  tone?: "light" | "dark";
  className?: string;
}

/** The People With Ideas logo with a short label, linking to their contact section. */
export function PeopleWithIdeasCredit({ label, tone = "light", className }: PeopleWithIdeasCreditProps) {
  return (
    <a
      className={["bbr-pwi", `bbr-pwi--${tone}`, className].filter(Boolean).join(" ")}
      href={PEOPLE_WITH_IDEAS_URL}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span className="bbr-pwi-label">{label}</span>
      <img className="bbr-pwi-logo" src={pwiLogo} alt="People With Ideas" width={800} height={147} loading="lazy" />
    </a>
  );
}
