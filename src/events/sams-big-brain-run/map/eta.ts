/**
 * Arrival estimates for points on the leg Sam is running.
 *
 * The model, kept simple so it can be explained to the crew:
 * - Hills cost time. Every 100 m of climbing counts as KM_PER_100M_CLIMB km of flat running
 *   (Naismith's rule, scaled for running), so a stretch is measured in "effort km".
 * - Sam's rate is elapsed time today (from the activity start to the latest position, so food and
 *   crew stops are in it) per effort km covered today. Early in the day that's noisy, so it's
 *   blended with the rate from his finished days, trusting today fully from FULL_TRUST_KM on.
 * - ETA = time of the latest (delayed) position + effort km to the point × rate, with a window
 *   that widens with distance (and more so while today's rate is still settling).
 *
 * Safety: the position is delayed. A precise time for a point he'll reach within NEAR_MIN minutes
 * would say where he is right now, so those get "probably near here now" instead of a time.
 */
import type { LiveSummary } from "../live/liveData";
import { elevationAtKm, stageByDay } from "./routeGeometry";

const KM_PER_100M_CLIMB = 0.8;
/** Elapsed time over moving time, for days where only moving time is known */
const BREAK_FACTOR = 1.15;
/** Rate used before there's anything to go on: 6:30 /km moving, plus breaks */
const FALLBACK_SEC_PER_EFFORT_KM = 390 * BREAK_FACTOR;
/** Today's own rate is trusted fully once he's this far into the day */
const FULL_TRUST_KM = 15;
/** Closer than this (minutes from now), no time is given */
export const NEAR_MIN = 20;
const ROUND_MS = 5 * 60 * 1000;

const effortKm = (km: number, climbM: number) => km + (climbM / 100) * KM_PER_100M_CLIMB;

/** Metres of climbing between two distances along the route (descents don't count). */
export function climbBetween(fromKm: number, toKm: number): number {
  let climb = 0;
  let prev = elevationAtKm(fromKm);
  for (let km = fromKm + 0.1; km < toKm; km += 0.1) {
    const h = elevationAtKm(km);
    if (h > prev) climb += h - prev;
    prev = h;
  }
  const end = elevationAtKm(toKm);
  return end > prev ? climb + end - prev : climb;
}

export type EtaModel = {
  /** Day being run */
  day: number;
  /** km along the route where today's leg starts and ends */
  legStartKm: number;
  legEndKm: number;
  /** Latest (delayed) position and its time */
  progressKm: number;
  asOfMs: number;
  /** Seconds per effort km, breaks included */
  secPerEffortKm: number;
  /** False while today's own rate is still mostly the prior (under FULL_TRUST_KM) */
  settled: boolean;
};

/** The model for the session in progress, or null when Sam isn't running. */
export function etaModel(s: LiveSummary | null): EtaModel | null {
  if (!s || s.state !== "live" || !s.live || !s.current) return null;
  const leg = stageByDay(s.current.day);
  if (!leg) return null;
  const live = s.live;
  const asOfMs = Date.parse(live.asOf);

  const startedMs = s.current.startedAt ? Date.parse(s.current.startedAt) : NaN;
  const elapsedSec =
    Number.isFinite(startedMs) && asOfMs > startedMs ? (asOfMs - startedMs) / 1000 : live.movingTimeSec * BREAK_FACTOR;
  const todayEffort = effortKm(live.todayKm, live.elevationGainTodayM);
  const today = todayEffort >= 0.5 ? elapsedSec / todayEffort : null;

  // Finished days: moving time plus the usual share of breaks, per effort km.
  let priorSec = 0;
  let priorEffort = 0;
  for (const st of s.stages) {
    if (st.status !== "complete" || !st.movingTimeSec || !st.actualKm) continue;
    priorSec += st.movingTimeSec * BREAK_FACTOR;
    priorEffort += effortKm(st.actualKm, st.elevationGainM ?? 0);
  }
  const prior = priorEffort > 0 ? priorSec / priorEffort : FALLBACK_SEC_PER_EFFORT_KM;

  const trust = today == null ? 0 : Math.min(1, live.todayKm / FULL_TRUST_KM);
  return {
    day: leg.day,
    legStartKm: leg.startKm,
    legEndKm: leg.startKm + leg.km,
    progressKm: s.progressKm,
    asOfMs,
    secPerEffortKm: trust * (today ?? 0) + (1 - trust) * prior,
    settled: trust >= 1,
  };
}

export type EtaReading =
  | { kind: "passed" }
  /** He'll be there within NEAR_MIN minutes, or may already have been: no time given */
  | { kind: "near" }
  | { kind: "ahead"; etaMs: number; earliestMs: number; latestMs: number; km: number; climbM: number };

const round = (ms: number) => Math.round(ms / ROUND_MS) * ROUND_MS;

export function estimateArrival(m: EtaModel, targetKm: number, nowMs: number): EtaReading {
  if (targetKm <= m.progressKm + 0.05) return { kind: "passed" };
  const km = targetKm - m.progressKm;
  const climbM = climbBetween(m.progressKm, targetKm);
  const sec = effortKm(km, climbM) * m.secPerEffortKm;
  const etaMs = m.asOfMs + sec * 1000;
  if (etaMs - nowMs < NEAR_MIN * 60 * 1000) return { kind: "near" };
  // ±10% plus 5 minutes; wider (±20%) while today's own pace is still settling.
  const spreadMs = (sec * (m.settled ? 0.1 : 0.2) + 300) * 1000;
  return {
    kind: "ahead",
    etaMs: round(etaMs),
    earliestMs: round(Math.max(nowMs, etaMs - spreadMs)),
    latestMs: round(etaMs + spreadMs),
    km,
    climbM,
  };
}
