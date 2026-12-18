import { useEffect, useId, useState, type ReactNode } from "react";
import { FiChevronLeft, FiChevronRight, FiChevronUp, FiMap, FiNavigation, FiX } from "react-icons/fi";
import { BBR_FACTS } from "../data/content";
import { ROUTE, ROUTE_STATUS } from "../data/route";
import {
  formatDuration,
  formatNzTime,
  formatPace,
  type LiveSummary,
  type StageView,
} from "../live/liveData";
import { ElevationProfile } from "./ElevationProfile";
import { estimateArrival, etaModel } from "./eta";
import { TOTAL_KM, stageByDay } from "./routeGeometry";
import type { RunMapViewProps } from "./RunMapView";
import { useSheetDrag } from "./useSheetDrag";

const km = (n: number) => `${Math.round(n).toLocaleString("en-NZ")} km`;
const metres = (n: number) => `${Math.round(n).toLocaleString("en-NZ")} m`;
/** Speed from the proxy's smoothed pace (seconds per km) */
const speedKmh = (secPerKm: number) => (secPerKm > 0 ? `${(3600 / secPerKm).toFixed(1)} km/h` : "-");

const clock = (ms: number) => formatNzTime(new Date(ms).toISOString());

/** The time now, refreshed every `everyMs`: arrival estimates are judged against it. */
function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(id);
  }, [everyMs]);
  return now;
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bbr-map-stat">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function headline(planned: boolean, s: LiveSummary | null): [string, string] {
  if (planned) return ["The planned route", `${ROUTE_STATUS}. ${BBR_FACTS.start} to ${BBR_FACTS.finish}.`];
  if (!s) return ["The planned route", "Live progress isn't available right now."];
  switch (s.state) {
    case "before":
      return [`Starts ${BBR_FACTS.startDate}`, `${ROUTE_STATUS}: ${BBR_FACTS.start} to ${BBR_FACTS.finish}`];
    case "live":
      return [
        `Day ${s.dayNumber} of ${BBR_FACTS.days}`,
        `${km(s.kmDone)} done` + (s.nextTown ? ` · ${s.nextTown.name} in about ${km(s.nextTown.kmToGo)}` : ""),
      ];
    case "between":
      return [
        `Day ${s.dayNumber} of ${BBR_FACTS.days} finished`,
        `${km(s.kmDone)} done` + (s.next ? ` · Next: ${s.next.from} → ${s.next.to}` : ""),
      ];
    case "after":
      return ["Run complete", `${km(s.kmDone)} over ${BBR_FACTS.days} days`];
  }
}

/** Day, towns and planned distance for one stage, plus what actually happened once it's finished. */
function StageCard({
  stage,
  onStep,
  onClose,
}: {
  stage: StageView;
  onStep: (day: number) => void;
  onClose: () => void;
}) {
  const finished = stage.status === "complete";
  return (
    <section className="bbr-map-section bbr-map-stage" aria-label={`Day ${stage.day}`}>
      <div className="bbr-map-stage-head">
        <div>
          <p className="bbr-map-label">
            Day {stage.day} of {ROUTE.length}
            {finished ? " · finished" : stage.status === "in-progress" ? " · today" : ""}
          </p>
          <h3 className="bbr-map-stage-title">
            {stage.from} → {stage.to}
          </h3>
          <p className="bbr-map-note">
            About {stage.km} km planned{stage.note ? `, ${stage.note}` : ""}
          </p>
        </div>
        <div className="bbr-map-stage-nav">
          <button type="button" aria-label="Previous day" disabled={stage.day <= 1} onClick={() => onStep(stage.day - 1)}>
            <FiChevronLeft size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next day"
            disabled={stage.day >= ROUTE.length}
            onClick={() => onStep(stage.day + 1)}
          >
            <FiChevronRight size={20} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Close day details" onClick={onClose}>
            <FiX size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
      {finished && (
        <dl className="bbr-map-stats">
          {stage.actualKm != null && <Stat label="Distance">{stage.actualKm.toFixed(1)} km</Stat>}
          {stage.movingTimeSec != null && <Stat label="Moving time">{formatDuration(stage.movingTimeSec)}</Stat>}
          {stage.movingTimeSec != null && stage.actualKm != null && (
            <Stat label="Pace">{formatPace(stage.movingTimeSec, stage.actualKm)}</Stat>
          )}
          {stage.elevationGainM != null && <Stat label="Climbed">{metres(stage.elevationGainM)}</Stat>}
          {stage.maxElevationM != null && <Stat label="Highest point">{metres(stage.maxElevationM)}</Stat>}
          {stage.avgCadenceSpm != null && <Stat label="Cadence">{Math.round(stage.avgCadenceSpm)} spm</Stat>}
          {stage.avgHeartRate != null && <Stat label="Avg heart rate">{Math.round(stage.avgHeartRate)} bpm</Stat>}
        </dl>
      )}
    </section>
  );
}

function Today({ s }: { s: LiveSummary }) {
  const live = s.live;
  if (s.state === "live" && live) {
    return (
      <section className="bbr-map-section" aria-label="Today">
        <p className="bbr-map-label">
          <span className="bbr-map-live-dot" aria-hidden="true" /> Today · Day {s.dayNumber}
          {s.current ? `, ${s.current.from} → ${s.current.to}` : ""}
        </p>
        {/* Telemetry: speed, height and cadence, with today's distance for context. */}
        <dl className="bbr-map-stats">
          <Stat label="Speed">{speedKmh(live.paceSecPerKm)}</Stat>
          <Stat label="Height">{metres(live.elevationM)}</Stat>
          <Stat label="Cadence">{Math.round(live.cadenceSpm)} spm</Stat>
          <Stat label="Today">{live.todayKm.toFixed(1)} km</Stat>
        </dl>
        <p className="bbr-map-delay">Position as of {formatNzTime(live.asOf)} NZ time (delayed for safety)</p>
        <p className="bbr-map-note">Tap anywhere on today's route for an estimate of when Sam will get there.</p>
      </section>
    );
  }
  if (s.state === "between") {
    const last = s.stages.find((st) => st.day === s.dayNumber);
    return (
      <section className="bbr-map-section" aria-label="Latest">
        <p className="bbr-map-label">Between sessions</p>
        {last ? (
          <p className="bbr-map-text">
            Day {last.day} finished in {last.to}
            {last.actualKm != null ? `: ${last.actualKm.toFixed(1)} km` : ""}
            {last.movingTimeSec ? ` in ${formatDuration(last.movingTimeSec)}` : ""}.
          </p>
        ) : (
          <p className="bbr-map-text">Sam isn't running right now.</p>
        )}
        {s.next && (
          <p className="bbr-map-text">
            Next: Day {s.next.day}, {s.next.from} → {s.next.to}, about {s.next.km} km.
          </p>
        )}
      </section>
    );
  }
  if (s.state === "before") {
    return (
      <section className="bbr-map-section" aria-label="Before the run">
        <p className="bbr-map-label">Before the run</p>
        <p className="bbr-map-text">
          Sam sets off from {BBR_FACTS.start} on {BBR_FACTS.startDate}. This map shows the planned route; his
          progress appears here once he starts.
        </p>
      </section>
    );
  }
  return (
    <section className="bbr-map-section" aria-label="Finished">
      <p className="bbr-map-label">Finished</p>
      <p className="bbr-map-text">
        Sam has run the whole route, {BBR_FACTS.start} to {BBR_FACTS.finish}.
      </p>
    </section>
  );
}

function Overall({ s }: { s: LiveSummary }) {
  const fraction = Math.min(1, s.progressKm / s.routeKm);
  return (
    <section className="bbr-map-section" aria-label="Overall">
      <p className="bbr-map-label">Overall</p>
      <p className="bbr-map-overall">
        <strong>{km(s.kmDone)}</strong> of about {BBR_FACTS.distanceKm.toLocaleString("en-NZ")} km
      </p>
      <div
        className="bbr-map-bar"
        role="progressbar"
        aria-label="Route completed"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fraction * 100)}
      >
        <div style={{ width: `${fraction * 100}%` }} />
      </div>
      <dl className="bbr-map-stats">
        <Stat label="Day">
          {s.dayNumber || "–"} of {BBR_FACTS.days}
        </Stat>
        <Stat label="Total climbing">{metres(s.totalElevationM)}</Stat>
        <Stat label="Total moving time">{formatDuration(s.totalMovingSec)}</Stat>
      </dl>
    </section>
  );
}

function NextTownCard({ s, now }: { s: LiveSummary; now: number }) {
  const t = s.nextTown;
  if (!t || s.state === "before") return null;
  // Same estimate as a tap on the map at the end of today's leg.
  const eta = etaModel(s);
  const arrival = eta ? estimateArrival(eta, eta.legEndKm, now) : null;
  return (
    <section className="bbr-map-section" aria-label="Next town">
      <p className="bbr-map-label">Next town</p>
      <p className="bbr-map-overall">
        <strong>{t.name}</strong> about {km(t.kmToGo)} to go
      </p>
      {arrival?.kind === "ahead" && (
        <p className="bbr-map-note">
          Estimated arrival about {clock(arrival.etaMs)} NZ time (likely {clock(arrival.earliestMs)} to{" "}
          {clock(arrival.latestMs)}). An estimate from his pace today, allowing for hills and breaks.
        </p>
      )}
      {arrival?.kind === "near" && <p className="bbr-map-note">Arriving soon.</p>}
    </section>
  );
}

/** Full-screen controls and stats: a bottom sheet on phones, a side panel on wide screens. */
export function MapPanel(props: RunMapViewProps) {
  const { planned, summary, selectedDay, activeDay, progressKm, wide, sheetOpen, view, threeD, canFollow } = props;
  const { onSelectDay, onSetView, onSetThreeD, onSetSheetOpen, onScrub, scrubKm, reducedMotion } = props;
  const bodyId = useId();
  const now = useNow(60_000);
  // Phones: the sheet drags open and shut. Wide screens: a fixed side panel.
  const { dockRef, sheetRef, headRef, bodyRef, consumeClick } = useSheetDrag({ enabled: !wide, open: sheetOpen, onOpenChange: onSetSheetOpen, reducedMotion });
  const [scope, setScope] = useState<"route" | "stage">(selectedDay != null ? "stage" : "route");
  // The elevation view follows the selection: a picked day shows that day, zooming back out (no
  // day picked) shows the whole route. The toggle still switches freely in between.
  const [scopeFor, setScopeFor] = useState(selectedDay);
  if (scopeFor !== selectedDay) {
    setScopeFor(selectedDay);
    setScope(selectedDay != null ? "stage" : "route");
  }

  const [title, sub] = headline(planned, summary);
  const stages: StageView[] = summary?.stages ?? ROUTE.map((r) => ({ ...r, status: "upcoming" }));
  const selected = stages.find((s) => s.day === selectedDay);
  const doneDays = planned ? activeDay : (summary?.completedDays ?? 0);

  // The stage the "this stage" profile shows: the one picked, else today's, else the next one.
  const focusDay =
    selectedDay ?? summary?.current?.day ?? (planned ? activeDay || 1 : (summary?.next?.day ?? ROUTE.length));
  const focus = stageByDay(focusDay);
  const range: [number, number] =
    scope === "stage" && focus ? [focus.startKm, focus.startKm + focus.km] : [0, TOTAL_KM];

  return (
    <div className="bbr-map-dock" ref={dockRef}>
      <div className="bbr-map-controls" role="group" aria-label="Map view">
        {canFollow && (
          <button type="button" aria-pressed={view === "follow"} onClick={() => onSetView("follow")}>
            <FiNavigation size={17} aria-hidden="true" /> Follow Sam
          </button>
        )}
        <button type="button" aria-pressed={view === "route"} onClick={() => onSetView("route")}>
          <FiMap size={17} aria-hidden="true" /> Whole route
        </button>
        <button
          type="button"
          className="bbr-map-controls-3d"
          aria-pressed={threeD}
          aria-label="3D terrain"
          onClick={() => onSetThreeD(!threeD)}
        >
          {threeD ? "3D" : "2D"}
        </button>
      </div>

      <section className={`bbr-map-sheet${sheetOpen ? " is-open" : ""}`} aria-label="Run details" ref={sheetRef}>
        {wide ? (
          <header className="bbr-map-sheet-head">
            <h2 className="bbr-map-sheet-title">{title}</h2>
            <p className="bbr-map-sheet-sub">{sub}</p>
          </header>
        ) : (
          <button
            type="button"
            ref={headRef}
            className="bbr-map-sheet-head bbr-map-sheet-handle"
            aria-expanded={sheetOpen}
            aria-controls={bodyId}
            onClick={() => {
              if (!consumeClick()) onSetSheetOpen(!sheetOpen);
            }}
          >
            <span className="bbr-map-sheet-grip" aria-hidden="true" />
            <span className="bbr-map-sheet-title">{title}</span>
            <span className="bbr-map-sheet-sub">{sub}</span>
            <FiChevronUp className="bbr-map-sheet-chevron" size={22} aria-hidden="true" />
            <span className="bbr-visually-hidden">{sheetOpen ? "Hide details" : "Show details"}</span>
          </button>
        )}

        {/* Always laid out (the sheet slides rather than grows); out of reach while closed. */}
        <div id={bodyId} className="bbr-map-sheet-body" ref={bodyRef} inert={!sheetOpen}>
          {selected && <StageCard stage={selected} onStep={onSelectDay} onClose={() => onSelectDay(null)} />}

          {!planned && summary && (
            <>
              <Today s={summary} />
              <NextTownCard s={summary} now={now} />
              {summary.state !== "before" && <Overall s={summary} />}
            </>
          )}

          <section className="bbr-map-section" aria-label="Elevation profile">
            <div className="bbr-map-profile-head">
              <p className="bbr-map-label">Elevation</p>
              <div className="bbr-map-toggle" role="group" aria-label="Elevation profile range">
                <button type="button" aria-pressed={scope === "route"} onClick={() => setScope("route")}>
                  Whole route
                </button>
                <button type="button" aria-pressed={scope === "stage"} onClick={() => setScope("stage")}>
                  Day {focusDay}
                </button>
              </div>
            </div>
            <ElevationProfile
              fromKm={range[0]}
              toKm={range[1]}
              progressKm={progressKm}
              scrubKm={scrubKm}
              onScrub={onScrub}
              label={scope === "stage" ? `Elevation profile for day ${focusDay}` : "Elevation profile for the whole route"}
            />
          </section>

          <section className="bbr-map-section" aria-label="Days">
            <p className="bbr-map-label">Days</p>
            <ol className="bbr-map-days">
              {stages.map((s) => (
                <li key={s.day}>
                  <button
                    type="button"
                    className={s.day <= doneDays ? "is-done" : undefined}
                    aria-pressed={s.day === selectedDay}
                    aria-label={`Day ${s.day}: ${s.from} to ${s.to}${s.day <= doneDays ? ", finished" : ""}`}
                    onClick={() => onSelectDay(s.day === selectedDay ? null : s.day)}
                  >
                    {s.day}
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </section>
    </div>
  );
}
