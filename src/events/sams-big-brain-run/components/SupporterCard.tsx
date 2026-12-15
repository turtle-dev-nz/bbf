import { useCampaignModals } from "../context/campaignModals";
import { supporterKey, timeAgo, type CampaignStatsState } from "../hooks/useCampaignStats";
import { usePrefersReducedMotion } from "../hooks/motion";
import { useFlipList } from "../hooks/useFlipList";
import { Odometer } from "./Odometer";
import { BBR_MONEY, BBR_MONEY_LINE } from "../data/content";
import "./SupporterCard.css";

interface SupporterCardProps {
  stats: CampaignStatsState;
}

const fmt = (n: number) => "$" + Math.round(n).toLocaleString("en-NZ");

function initialOf(name: string) {
  const ch = name.trim().charAt(0);
  return ch ? ch.toUpperCase() : "♥";
}

/** Progress and the ask together at the top (so the button is on the first screen on phones), then latest backers. */
export function SupporterCard({ stats }: SupporterCardProps) {
  const { openDonate } = useCampaignModals();
  const latest = stats.recent.slice(0, 3);
  const hasCount = stats.supporterCount !== null && stats.supporterCount > 0;
  const hasTotal = !stats.failed && stats.total > 0;
  const total = fmt(stats.total);
  const count = (stats.supporterCount ?? 0).toLocaleString("en-NZ");
  // Long figures ("$100,250" and "1,204") need smaller type to share the row.
  const compact = total.length + count.length > 9;
  const reduced = usePrefersReducedMotion();
  const { listRef, itemRef } = useFlipList<HTMLUListElement, HTMLLIElement>(latest.map(supporterKey), reduced);

  return (
    <aside className="bbr-supporters" aria-label="Campaign progress">
      {stats.isLoading ? (
        <div className="bbr-supporters-skeleton" role="status" aria-label="Loading supporters">
          <span />
          <span />
        </div>
      ) : hasTotal || hasCount ? (
        <div className={`bbr-supporters-stats${compact ? " bbr-supporters-stats--compact" : ""}`}>
          {hasTotal && (
            <div className="bbr-supporters-stat">
              <Odometer className="bbr-supporters-number" value={total} />
              <span className="bbr-supporters-label">{BBR_MONEY.raisedLabel}</span>
            </div>
          )}
          {hasCount && (
            <div className="bbr-supporters-stat">
              <Odometer className="bbr-supporters-number" value={count} />
              <span className="bbr-supporters-label">
                <span className="bbr-visually-hidden">{stats.supporterCount === 1 ? "person " : "people "}</span>
                backing Sam
              </span>
            </div>
          )}
        </div>
      ) : (
        <p className="bbr-supporters-prompt">
          {stats.failed ? "Join the people backing Sam" : "Be one of the first to back Sam"}
        </p>
      )}

      <button className="bbr-btn bbr-btn--lg bbr-btn--block" type="button" onClick={() => openDonate("hero_card")}>
        No Brainer - Donate
      </button>
      <p className="bbr-supporters-note">{BBR_MONEY_LINE} · Secure payment via Raisely</p>

      {latest.length > 0 && (
        <ul ref={listRef} className="bbr-supporters-list" aria-label="Latest supporters" aria-live="polite">
          {latest.map((s) => (
            <li key={supporterKey(s)} ref={itemRef(supporterKey(s))}>
              <span className="bbr-supporters-avatar" aria-hidden="true">
                {initialOf(s.name)}
              </span>
              <span className="bbr-supporters-name">
                <strong>{s.name}</strong> backed Sam
              </span>
              <span className="bbr-supporters-when">{timeAgo(s.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
