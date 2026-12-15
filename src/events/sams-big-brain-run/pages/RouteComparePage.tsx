import { lazy, Suspense, useRef, useState } from "react";
import { CampaignLayout } from "../components/CampaignLayout";
import proposal from "../data/routeProposal.json";
import type { CompareView } from "../map/RouteCompareMap";
import "./RouteComparePage.css";

const RouteCompareMap = lazy(() => import("../map/RouteCompareMap"));

const VIEWS: { id: CompareView; label: string }[] = [
  { id: "both", label: "Both" },
  { id: "current", label: "Current" },
  { id: "proposed", label: "Proposed" },
];

const MIN = proposal.minKm;
const { stages } = proposal;
const shortNow = stages.filter((s) => s.currentKm < MIN).length;
const shortProposed = stages.filter((s) => s.km < MIN).length;
const km = (n: number) => `${n.toFixed(1)} km`;
const total = (n: number) => `${Math.round(n).toLocaleString("en-NZ")} km`;

/**
 * Internal, dev and staging only (SHOW_LIVE_DASHBOARD): the current route beside a proposal in which
 * every day is at least a marathon. The public map and list don't use any of this.
 */
export function RouteComparePage() {
  const [view, setView] = useState<CompareView>("both");
  const [day, setDay] = useState<number | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);

  const pick = (next: number | null) => {
    setDay(next);
    if (next != null) mapRef.current?.scrollIntoView({ block: "center" });
  };

  return (
    <CampaignLayout>
      <section className="bbr-section">
        <div className="bbr-wrap bbr-stack bbr-stack--lg">
          <header className="bbr-stack">
            <p className="bbr-eyebrow">Internal · proposal only</p>
            <h1 className="bbr-h2">Route comparison</h1>
            <p className="bbr-body">
              Every day needs to be at least {MIN} km. Current route: {shortNow} days are too short,{" "}
              {total(proposal.currentTotalKm)} in all. Proposed: {shortProposed === 0 ? "none" : shortProposed} too short,{" "}
              {total(proposal.totalKm)} in all.
            </p>
          </header>

          <div className="bbr-cmp-bar">
            <div className="bbr-cmp-views" role="group" aria-label="Route shown">
              {VIEWS.map((v) => (
                <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)}>
                  {v.label}
                </button>
              ))}
            </div>
            <button className="bbr-btn bbr-btn--ghost bbr-btn--sm" type="button" disabled={day == null} onClick={() => pick(null)}>
              Whole route
            </button>
          </div>

          <div ref={mapRef} className="bbr-cmp-map">
            <Suspense fallback={<p className="bbr-muted">Loading the map…</p>}>
              <RouteCompareMap view={view} day={day} />
            </Suspense>
          </div>

          <ul className="bbr-cmp-key">
            <li>
              <span className="bbr-cmp-dot bbr-cmp-dot--same" /> Day start, same on both
            </li>
            <li>
              <span className="bbr-cmp-dot bbr-cmp-dot--current" /> Current start, would move
            </li>
            <li>
              <span className="bbr-cmp-dot bbr-cmp-dot--proposed" /> Proposed start
            </li>
            <li>
              <span className="bbr-cmp-line bbr-cmp-line--current" /> Current line
            </li>
            <li>
              <span className="bbr-cmp-line bbr-cmp-line--proposed" /> Proposed line
            </li>
          </ul>
          <p className="bbr-muted bbr-cmp-credit">
            <a href="https://openfreemap.org">OpenFreeMap</a> ·{" "}
            <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> ·{" "}
            <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> ·{" "}
            <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain: Mapzen / AWS</a>
          </p>

          <div className="bbr-cmp-table-wrap">
            <table className="bbr-cmp-table">
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Proposed leg</th>
                  <th scope="col">Current</th>
                  <th scope="col">Proposed</th>
                </tr>
              </thead>
              <tbody>
                {stages.map((s, i) => {
                  const moved = s.startMoved || stages[i + 1]?.startMoved;
                  return (
                    <tr key={s.day} className={[moved && "is-changed", s.day === day && "is-picked"].filter(Boolean).join(" ")}>
                      <td>
                        <button type="button" aria-pressed={s.day === day} aria-label={`Show day ${s.day} on the map`} onClick={() => pick(s.day === day ? null : s.day)}>
                          {s.day}
                        </button>
                      </td>
                      <td>
                        {s.from} → {s.to}
                        {"note" in s && <span className="bbr-cmp-note">{s.note}</span>}
                      </td>
                      <td className={s.currentKm < MIN ? "is-short" : undefined}>
                        {km(s.currentKm)}
                        {s.currentKm < MIN && " (short)"}
                      </td>
                      <td>{moved ? km(s.km) : "No change"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </CampaignLayout>
  );
}
