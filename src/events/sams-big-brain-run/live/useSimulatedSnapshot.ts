import { useEffect, useState } from "react";
import { stageEndKm, stageStartKm, type LiveSession, type LiveSnapshot } from "./liveData";

/**
 * PREVIEW ONLY (dev and staging, via ?mockDay=N). Brings the static mock to life so the live map
 * and telemetry can be seen moving: every couple of seconds Sam moves on along the planned line,
 * and speed, height and cadence change the way they would on a run.
 *
 * - Time runs fast (SPEED_UP), so the marker visibly moves at follow zoom.
 * - Height is read off the route's own elevation profile, so it matches the climbs on the map.
 * - Speed drifts and drops on climbs; cadence follows speed.
 * - At the end of the day's stage he loops back to its start, so the preview keeps going.
 *
 * Never used with real data: the real proxy sends delayed, rounded positions.
 */
const TICK_MS = 2000;
/** Simulated seconds per real second */
const SPEED_UP = 30;

type Sim = { tick: number; progressKm: number; live: LiveSession };

export function useSimulatedSnapshot(base: LiveSnapshot | null, enabled: boolean): LiveSnapshot | null {
  const [sim, setSim] = useState<Sim | null>(null);

  useEffect(() => {
    const day = base?.stages.find((s) => s.status === "in-progress")?.day;
    if (!enabled || !base?.live || day == null) return;
    const startKm = stageStartKm(day);
    const endKm = stageEndKm(day);

    let heightAt: ((km: number) => number) | null = null;
    let cancelled = false;
    // The elevation profile lives in the lazy map chunk; the map loads it anyway.
    void import("../map/routeGeometry").then((m) => {
      if (!cancelled) heightAt = m.elevationAtKm;
    });

    let state: Sim = { tick: 0, progressKm: base.progressKm, live: { ...base.live } };
    const id = window.setInterval(() => {
      const t = state.tick + 1;
      const prevKm = state.progressKm;
      const prevHeight = heightAt ? heightAt(prevKm) : state.live.elevationM;

      // Grade over the next 200 m: climbs slow him down, descents speed him up a little.
      const grade = heightAt ? (heightAt(prevKm + 0.2) - prevHeight) / 200 : 0;
      const drift = 0.9 * Math.sin(t / 9) + 0.45 * Math.sin(t / 3.7) + 0.25 * Math.sin(t * 1.9);
      const speedKmh = Math.min(13, Math.max(6, 10.2 + drift - grade * 25));
      const stepKm = (speedKmh / 3600) * (TICK_MS / 1000) * SPEED_UP;

      let progressKm = prevKm + stepKm;
      let todayKm = state.live.todayKm + stepKm;
      let gain = state.live.elevationGainTodayM;
      if (progressKm >= endKm) {
        progressKm = startKm;
        todayKm = 0;
        gain = 0;
      }
      const height = heightAt ? heightAt(progressKm) : prevHeight;
      if (height > prevHeight && progressKm > prevKm) gain += height - prevHeight;

      const simSec = (TICK_MS / 1000) * SPEED_UP;
      state = {
        tick: t,
        progressKm,
        live: {
          ...state.live,
          asOf: new Date(Date.parse(state.live.asOf) + simSec * 1150).toISOString(),
          todayKm,
          movingTimeSec: state.live.movingTimeSec + simSec,
          paceSecPerKm: 3600 / speedKmh,
          cadenceSpm: Math.round(150 + speedKmh * 2.1 + 2 * Math.sin(t / 2.3)),
          elevationM: height,
          elevationGainTodayM: gain,
        },
      };
      setSim(state);
    }, TICK_MS);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [base, enabled]);

  if (!enabled || !base || !sim) return base;
  return {
    ...base,
    progressKm: sim.progressKm,
    live: sim.live,
    stages: base.stages.map((s) => (s.status === "in-progress" ? { ...s, actualKm: sim.live.todayKm } : s)),
  };
}
