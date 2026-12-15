/**
 * Live-run data model for the Follow page map and the (hidden) dashboard.
 *
 * Source of truth is Sam's Garmin watch. Garmin credentials must stay server-side, so the browser
 * never talks to Garmin: a small proxy (a Cloudflare Worker) reads LiveTrack and completed
 * activities, normalises them to `LiveSnapshot`, and serves that JSON at LIVE_DATA_URL.
 * Until LIVE_DATA_URL is set, the dashboard runs on mock data derived from the planned route.
 *
 * PRIVACY CONTRACT (the proxy enforces it; the client is built so it cannot break it):
 * - The proxy delays Sam's position by about 30 to 60 minutes and snaps it to the planned route
 *   before anything reaches a browser. It sends a distance along the route, never coordinates.
 * - The client places Sam's marker by measuring `progressKm` along the planned line
 *   (data/routeTrack.json). It has no field for raw GPS and `normaliseSnapshot` drops unknown fields.
 * - Overnight stops and crew locations are never sent. A finished day ends at the stage's town.
 * - Heart rate is optional and only shown when present.
 * - The delay is always shown, using `live.asOf` ("Position as of 2:40 pm, delayed for safety").
 */
import { BBR_FACTS } from "../data/content";
import { ROUTE, ROUTE_TOTAL_KM, type RouteStage } from "../data/route";
import TRACK_INDEX from "../data/routeTrackIndex.json";

export type StageStatus = "upcoming" | "in-progress" | "complete";

export type StageResult = {
  day: number;
  status: StageStatus;
  /** Distance actually covered, km (watch distance; for the stage in progress, the same as live.todayKm) */
  actualKm?: number;
  /** Moving time, seconds */
  movingTimeSec?: number;
  /** Total ascent, metres */
  elevationGainM?: number;
  avgHeartRate?: number;
  /** Average cadence, steps per minute */
  avgCadenceSpm?: number;
  /** Highest point of the day, metres */
  maxElevationM?: number;
  /** ISO timestamp the activity started */
  startedAt?: string;
};

/** The session in progress. Present only while Sam is running. Every value is as of `asOf`. */
export type LiveSession = {
  /** ISO time of the delayed position these numbers belong to. Not "now": 30 to 60 minutes behind. */
  asOf: string;
  /** Distance covered today, km */
  todayKm: number;
  /** Moving time today, seconds */
  movingTimeSec: number;
  /** Recent pace, seconds per km (smoothed by the proxy) */
  paceSecPerKm: number;
  /** Recent cadence, steps per minute */
  cadenceSpm: number;
  /** Height above sea level, metres */
  elevationM: number;
  /** Total ascent so far today, metres */
  elevationGainTodayM: number;
  /** Optional. Hidden in the UI unless the proxy sends it. */
  heartRate?: number;
};

export type LiveSnapshot = {
  /** ISO timestamp the proxy last pulled from Garmin */
  updatedAt: string;
  /** Optional Garmin LiveTrack share link for the current session. Internal dashboard only. */
  liveTrackUrl?: string;
  /**
   * Distance along the planned route line (data/routeTrack.json), km. Already delayed, snapped to
   * the route and rounded (to 0.5 km) by the proxy. This is the only position the client receives.
   * Between sessions it sits at the end of the last finished stage, i.e. at that stage's town.
   */
  progressKm: number;
  /** The session in progress, if Sam is running right now (as far as the delayed data shows). */
  live?: LiveSession;
  stages: StageResult[];
};

export type StageView = RouteStage & StageResult;

/** before: nothing run yet. live: session in progress. between: resting between sessions. after: finished. */
export type RunState = "before" | "live" | "between" | "after";

export type NextTown = {
  name: string;
  /** Distance left along the planned line, km */
  kmToGo: number;
  /** Rough arrival time (ISO), from today's average pace. Only while a session is live. An estimate. */
  etaIso?: string;
};

export type LiveSummary = {
  stages: StageView[];
  completedDays: number;
  kmDone: number;
  kmPlanned: number;
  current?: StageView;
  next?: StageView;
  totalMovingSec: number;
  totalElevationM: number;
  state: RunState;
  /** Day being run (live), or the last day finished (between / after). 0 before the run. */
  dayNumber: number;
  /** Distance along the planned line, km, clamped to the line */
  progressKm: number;
  /** Length of the planned line, km */
  routeKm: number;
  live?: LiveSession;
  nextTown?: NextTown;
};

/* ── Planned line: where each stage starts and ends, in km along routeTrack.json ── */

export const TRACK_TOTAL_KM: number = TRACK_INDEX.totalKm;
const TRACK_STAGES = new Map(TRACK_INDEX.stages.map((s) => [s.day, s]));

export function stageStartKm(day: number): number {
  return TRACK_STAGES.get(day)?.startKm ?? 0;
}
export function stageEndKm(day: number): number {
  const s = TRACK_STAGES.get(day);
  return s ? s.startKm + s.km : 0;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function summarise(snapshot: LiveSnapshot): LiveSummary {
  const byDay = new Map(snapshot.stages.map((s) => [s.day, s]));
  const stages: StageView[] = ROUTE.map((r) => ({ ...r, status: "upcoming", ...byDay.get(r.day) }));

  const complete = stages.filter((s) => s.status === "complete");
  const current = stages.find((s) => s.status === "in-progress");
  const next = stages.find((s) => s.status === "upcoming");
  const lastComplete = complete[complete.length - 1];

  const state: RunState =
    complete.length === stages.length
      ? "after"
      : snapshot.live && current
        ? "live"
        : complete.length === 0 && !current
          ? "before"
          : "between";

  const progressKm = clamp(snapshot.progressKm, 0, TRACK_TOTAL_KM);
  const live = state === "live" ? snapshot.live : undefined;

  let nextTown: NextTown | undefined;
  const heading = current ?? next;
  if (heading && state !== "after") {
    const kmToGo = Math.max(0, stageEndKm(heading.day) - progressKm);
    nextTown = { name: heading.to, kmToGo };
    if (live && live.todayKm >= 1 && live.movingTimeSec > 0) {
      const avgPace = live.movingTimeSec / live.todayKm;
      nextTown.etaIso = new Date(Date.parse(live.asOf) + kmToGo * avgPace * 1000).toISOString();
    }
  }

  return {
    stages,
    completedDays: complete.length,
    kmDone: stages.reduce((sum, s) => sum + (s.actualKm ?? 0), 0),
    kmPlanned: ROUTE_TOTAL_KM,
    current,
    next,
    totalMovingSec: stages.reduce((sum, s) => sum + (s.movingTimeSec ?? 0), 0),
    totalElevationM: stages.reduce((sum, s) => sum + (s.elevationGainM ?? 0), 0),
    state,
    dayNumber: state === "live" && current ? current.day : (lastComplete?.day ?? 0),
    progressKm,
    routeKm: TRACK_TOTAL_KM,
    live,
    nextTown,
  };
}

/** One-sentence status, used for the map's aria-live region and its text alternative. */
export function describeSummary(s: LiveSummary): string {
  const km = `${Math.round(s.kmDone).toLocaleString("en-NZ")} km done`;
  switch (s.state) {
    case "before":
      return `The run starts ${BBR_FACTS.startDate}. Planned route: ${BBR_FACTS.start} to ${BBR_FACTS.finish}, ${BBR_FACTS.days} days.`;
    case "live":
      return (
        `Day ${s.dayNumber} of ${BBR_FACTS.days}. ${km}.` +
        (s.nextTown ? ` Next town: ${s.nextTown.name}, about ${Math.round(s.nextTown.kmToGo)} km away.` : "")
      );
    case "between":
      return (
        `Day ${s.dayNumber} of ${BBR_FACTS.days} finished. ${km}.` +
        (s.next ? ` Next stage: ${s.next.from} to ${s.next.to}, about ${s.next.km} km.` : "")
      );
    case "after":
      return `Run complete. ${km} over ${BBR_FACTS.days} days, ${BBR_FACTS.start} to ${BBR_FACTS.finish}.`;
  }
}

/** Nothing run yet: the planned route only. Used before the run and when there is no data source. */
export function emptySnapshot(): LiveSnapshot {
  return {
    updatedAt: new Date().toISOString(),
    progressKm: 0,
    stages: ROUTE.map((r) => ({ day: r.day, status: "upcoming" })),
  };
}

/** Rough height of each stage (m), so mock "current height" looks right for where Sam would be. */
const MOCK_ALTITUDE_M = [
  60, 30, 80, 150, 120, 90, 40, 60, 50, 40, 30, 30, 50, 120, 250, 200, 500, 800, 650, 600, 250, 30, 20, 30, 60,
];

/**
 * Deterministic mock: first `daysDone` days complete, the next one 40% run.
 * `live: false` leaves that next day untouched instead (the "between sessions" and "before" states).
 * Everything except `updatedAt` is stable across renders and varies by day.
 */
export function mockSnapshot(daysDone: number, { live = true }: { live?: boolean } = {}): LiveSnapshot {
  let progressKm = 0;
  let session: LiveSession | undefined;

  const stages: StageResult[] = ROUTE.map((r, i) => {
    const startedAt = new Date(Date.UTC(2027, 0, 15 + r.day, 18, 0)).toISOString(); // 7 am NZDT
    const paceSec = 372 + ((r.day * 29) % 31); // 6:12 to 6:42 /km, stable per day
    const gainM = 300 + ((r.day * 53) % 700);
    const altitude = MOCK_ALTITUDE_M[i] ?? 60;

    if (i < daysDone) {
      const variance = ((r.day * 37) % 11) / 10 - 0.5; // -0.5..+0.5 km, stable per day
      const km = Math.round((r.km + variance) * 10) / 10;
      progressKm = stageEndKm(r.day);
      return {
        day: r.day,
        status: "complete",
        actualKm: km,
        movingTimeSec: Math.round(km * paceSec),
        elevationGainM: gainM,
        avgHeartRate: 128 + ((r.day * 7) % 14),
        avgCadenceSpm: 166 + ((r.day * 5) % 9),
        maxElevationM: altitude + 40 + ((r.day * 31) % 160),
        startedAt,
      };
    }
    if (i === daysDone && live) {
      const fraction = 0.4;
      const todayKm = Math.round(r.km * fraction * 10) / 10;
      const movingTimeSec = Math.round(todayKm * paceSec);
      const trackKm = stageEndKm(r.day) - stageStartKm(r.day);
      progressKm = Math.round((stageStartKm(r.day) + trackKm * fraction) * 2) / 2;
      session = {
        // Elapsed time runs a little ahead of moving time (stops for food and crew).
        asOf: new Date(Date.parse(startedAt) + Math.round(movingTimeSec * 1.15) * 1000).toISOString(),
        todayKm,
        movingTimeSec,
        paceSecPerKm: paceSec + ((r.day * 13) % 25) - 12,
        cadenceSpm: 164 + ((r.day * 5) % 11),
        elevationM: altitude,
        elevationGainTodayM: Math.round(gainM * fraction),
        // Left out every sixth day, to exercise the "no heart rate" layout.
        ...(r.day % 6 === 0 ? {} : { heartRate: 132 + ((r.day * 7) % 12) }),
      };
      return { day: r.day, status: "in-progress", actualKm: todayKm, startedAt };
    }
    return { day: r.day, status: "upcoming" };
  });

  return {
    updatedAt: new Date().toISOString(),
    progressKm,
    live: session,
    stages,
  };
}

/* ── Reading the proxy's JSON ── */

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);

/**
 * Copies only the fields in the contract. Anything else the proxy sends (a stray coordinate,
 * say) is dropped here, so it can never reach component state or the page.
 */
export function normaliseSnapshot(data: unknown): LiveSnapshot {
  const d = (data ?? {}) as Record<string, unknown>;
  if (!Array.isArray(d.stages)) throw new Error("Live data missing stages");

  const stages: StageResult[] = [];
  for (const raw of d.stages as Record<string, unknown>[]) {
    const day = num(raw?.day);
    if (day === undefined) continue;
    const status: StageStatus =
      raw.status === "complete" || raw.status === "in-progress" ? raw.status : "upcoming";
    stages.push({
      day,
      status,
      actualKm: num(raw.actualKm),
      movingTimeSec: num(raw.movingTimeSec),
      elevationGainM: num(raw.elevationGainM),
      avgHeartRate: num(raw.avgHeartRate),
      avgCadenceSpm: num(raw.avgCadenceSpm),
      maxElevationM: num(raw.maxElevationM),
      startedAt: str(raw.startedAt),
    });
  }

  // If the proxy sends no progress, fall back to the end of the last finished stage (a town).
  const lastDone = stages.filter((s) => s.status === "complete").pop();
  const progressKm = num(d.progressKm) ?? (lastDone ? stageEndKm(lastDone.day) : 0);

  let live: LiveSession | undefined;
  const l = d.live as Record<string, unknown> | undefined;
  const asOf = str(l?.asOf);
  if (l && asOf && !Number.isNaN(Date.parse(asOf))) {
    live = {
      asOf,
      todayKm: num(l.todayKm) ?? 0,
      movingTimeSec: num(l.movingTimeSec) ?? 0,
      paceSecPerKm: num(l.paceSecPerKm) ?? 0,
      cadenceSpm: num(l.cadenceSpm) ?? 0,
      elevationM: num(l.elevationM) ?? 0,
      elevationGainTodayM: num(l.elevationGainTodayM) ?? 0,
      heartRate: num(l.heartRate),
    };
  }

  return {
    updatedAt: str(d.updatedAt) ?? new Date().toISOString(),
    liveTrackUrl: str(d.liveTrackUrl),
    progressKm,
    live,
    stages,
  };
}

export async function fetchSnapshot(url: string, signal?: AbortSignal): Promise<LiveSnapshot> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Live data request failed: ${res.status}`);
  return normaliseSnapshot(await res.json());
}

/* ── Formatting ── */

export function formatDuration(sec: number): string {
  const totalMin = Math.round(sec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

/** Pace from seconds per km: "6:24 /km". */
export function formatPaceSec(secPerKm: number): string {
  if (!secPerKm || !Number.isFinite(secPerKm)) return "–";
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")} /km`;
}

export function formatPace(sec: number, km: number): string {
  return km ? formatPaceSec(sec / km) : "–";
}

const NZ_CLOCK = new Intl.DateTimeFormat("en-NZ", {
  timeZone: "Pacific/Auckland",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** New Zealand clock time, whatever the visitor's own timezone: "2:40 pm". */
export function formatNzTime(iso: string): string {
  return NZ_CLOCK.format(new Date(iso)).replace(/\s+/g, " ").toLowerCase();
}
