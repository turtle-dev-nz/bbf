/**
 * The planned line (data/routeTrack.json, built by scripts/build-route.mjs) and the maths for
 * finding things along it. Part of the lazy map chunk: do not import this from page code.
 *
 * Sam's position always comes from here: a distance along this line, never a GPS fix.
 */
import rawTrack from "../data/routeTrack.json";

export type LngLat = [number, number];

export type TrackStage = {
  day: number;
  /** km along the whole route where this stage starts */
  startKm: number;
  /** length of this stage's line, km */
  km: number;
  coords: LngLat[];
  /** a ferry part-way through the day: coords[at - 1] to coords[at] is not run; `via` shapes the crossing */
  gap?: { at: number; via: LngLat[] };
  /** km run from the stage start to each coordinate (a ferry adds none) */
  cum: number[];
  /** heights in metres, evenly spaced from the stage start to its end */
  ele: number[];
};

const R = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in km. Same formula as scripts/build-route.mjs, so distances agree. */
function haversineKm(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const STAGES: TrackStage[] = rawTrack.stages.map((s) => {
  const coords = s.coords as LngLat[];
  const gap = "gap" in s ? (s.gap as TrackStage["gap"]) : undefined;
  const cum = [0];
  for (let i = 1; i < coords.length; i++) {
    cum.push(cum[i - 1] + (i === gap?.at ? 0 : haversineKm(coords[i - 1], coords[i])));
  }
  return { day: s.day, startKm: s.startKm, km: s.km, coords, gap, cum, ele: s.ele };
});

export const TOTAL_KM: number = rawTrack.totalKm;

/** [[west, south], [east, north]] of the whole line */
export const BOUNDS: [LngLat, LngLat] = (() => {
  let w = 180;
  let s = 90;
  let e = -180;
  let n = -90;
  for (const stage of STAGES) {
    for (const [lng, lat] of stage.coords) {
      if (lng < w) w = lng;
      if (lng > e) e = lng;
      if (lat < s) s = lat;
      if (lat > n) n = lat;
    }
  }
  return [
    [w, s],
    [e, n],
  ];
})();

const clampKm = (km: number) => Math.min(TOTAL_KM, Math.max(0, km));

/**
 * The stage a distance falls in. Exactly on a boundary means the earlier stage, so a finished
 * day stays with its own stage and not the start of the next one.
 */
export function stageAtKm(km: number): TrackStage {
  const k = clampKm(km);
  return STAGES.find((s) => k <= s.startKm + s.km + 1e-6) ?? STAGES[STAGES.length - 1];
}

export function stageByDay(day: number): TrackStage | undefined {
  return STAGES.find((s) => s.day === day);
}

/** Index of the last coordinate at or before `local` km into the stage (binary search). */
function segmentIndex(stage: TrackStage, local: number): number {
  let lo = 0;
  let hi = stage.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (stage.cum[mid] <= local) lo = mid;
    else hi = mid;
  }
  return lo;
}

function pointInStage(stage: TrackStage, local: number): LngLat {
  const l = Math.min(stage.km, Math.max(0, local));
  const i = segmentIndex(stage, l);
  const a = stage.coords[i];
  const b = stage.coords[Math.min(i + 1, stage.coords.length - 1)];
  const span = stage.cum[Math.min(i + 1, stage.cum.length - 1)] - stage.cum[i];
  const t = span > 0 ? (l - stage.cum[i]) / span : 0;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** The point `km` along the route. */
export function pointAtKm(km: number): LngLat {
  const stage = stageAtKm(km);
  return pointInStage(stage, clampKm(km) - stage.startKm);
}

/** The stage's first `count` coordinates (all by default) as lines: one, or two either side of a ferry. */
export function stageLines(stage: TrackStage, count = stage.coords.length): LngLat[][] {
  const at = stage.gap?.at;
  if (at === undefined || count <= at) return [stage.coords.slice(0, count)];
  return [stage.coords.slice(0, at), stage.coords.slice(at, count)];
}

/** The route from the start up to `km`, at least one line per stage (the ferry gap stays a gap). */
export function linesUpTo(km: number): LngLat[][] {
  const k = clampKm(km);
  const out: LngLat[][] = [];
  if (k <= 0) return out;
  for (const stage of STAGES) {
    if (k >= stage.startKm + stage.km - 1e-6) {
      out.push(...stageLines(stage));
      continue;
    }
    const local = k - stage.startKm;
    if (local > 0) {
      const i = segmentIndex(stage, local);
      const lines = stageLines(stage, i + 1);
      lines[lines.length - 1].push(pointInStage(stage, local));
      out.push(...lines);
    }
    break;
  }
  return out;
}

/** Height (m) at `km` along the route, interpolated from the stage's samples. */
export function elevationAtKm(km: number): number {
  const stage = stageAtKm(km);
  const f = stage.km > 0 ? Math.min(1, Math.max(0, (clampKm(km) - stage.startKm) / stage.km)) : 0;
  const pos = f * (stage.ele.length - 1);
  const i = Math.floor(pos);
  const a = stage.ele[i] ?? 0;
  const b = stage.ele[Math.min(i + 1, stage.ele.length - 1)] ?? a;
  return a + (b - a) * (pos - i);
}

export type ProfilePoint = { km: number; ele: number };

/** Elevation samples between two distances, thinned to at most `maxPoints` for drawing. */
export function profileBetween(fromKm: number, toKm: number, maxPoints = 500): ProfilePoint[] {
  const all: ProfilePoint[] = [];
  for (const stage of STAGES) {
    if (stage.startKm + stage.km < fromKm || stage.startKm > toKm) continue;
    const step = stage.km / (stage.ele.length - 1);
    stage.ele.forEach((ele, i) => {
      const km = stage.startKm + i * step;
      if (km >= fromKm - 1e-6 && km <= toKm + 1e-6) all.push({ km, ele });
    });
  }
  if (all.length <= maxPoints) return all;

  // Keep the highest sample in each bucket, so thinning never flattens a summit.
  const bucket = all.length / maxPoints;
  const out: ProfilePoint[] = [];
  for (let b = 0; b < maxPoints; b++) {
    const slice = all.slice(Math.floor(b * bucket), Math.floor((b + 1) * bucket));
    if (slice.length) out.push(slice.reduce((hi, p) => (p.ele > hi.ele ? p : hi)));
  }
  out[0] = all[0];
  out[out.length - 1] = all[all.length - 1];
  return out;
}
