#!/usr/bin/env node
/**
 * Builds the planned-route track for the live run map.
 *
 *   node scripts/build-route.mjs
 *
 * Input: scripts/route-proposed.geojson, the route the site shows. NOT YET CONFIRMED by the organisers.
 * It is their "V3 SBBR 2027 complete satellite mapbook" (15 Dec 2026) with eight day breaks moved and the
 * 42 Traverse restored on day 17, so that every day is at least 42.2 km.
 *
 * scripts/route-v3.geojson is the V3 mapbook route unchanged. To go back to it: restore data/route.ts
 * from git (commit 3616a3d) and run  node scripts/build-route.mjs --input scripts/route-v3.geojson
 * V3 joins the two tracks the mapbook is drawn from, split into days at the mapbook's own day markers:
 *   On The Go Map 01a26e86-fd8d-74e9-9100-382bd4815073   everything except Auckland
 *   Mapometer 5672981 "Auckland Part 2"                  day 10, and reversed for the end of day 9
 * One LineString per day (`day`). A day broken by a ferry has several, in order, with the crossing
 * between them marked `ferry: true`. Ferry km are never counted.
 *
 * Options:
 *   --input file       another GeoJSON file in the same shape
 *   --tolerance 10     Douglas-Peucker tolerance in metres
 *   --sample 0.4       elevation sample spacing in km
 *   --no-elevation     skip the Open-Meteo lookups (heights become 0)
 *   --fresh            ignore cached height responses (kept in the system temp folder)
 *
 * Output (committed, both in src/events/sams-big-brain-run/data/):
 *   routeTrack.json       the line and elevation samples per stage. Loaded by the lazy map chunk only.
 *   routeTrackIndex.json  per-stage start/length in km along the line. Tiny; safe for the main bundle.
 *
 * The Garmin proxy must snap positions to the SAME routeTrack.json, so `progressKm` means the same
 * thing on both sides. Re-run this and redeploy both whenever the route changes.
 *
 * Needs Node 22.18+ (imports route.ts directly). No dependencies. Open-Meteo is free and keyless;
 * requests are spaced out, so a first full run takes a few minutes.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ROUTE } from "../src/events/sams-big-brain-run/data/route.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = resolve(ROOT, "src/events/sams-big-brain-run/data");
const USER_AGENT = "route-build-script/1.0";
const CACHE_DIR = resolve(tmpdir(), "route-build-cache");

const args = parseArgs(process.argv.slice(2));
const TOLERANCE_M = Number(args.tolerance ?? 10);
const SAMPLE_KM = Number(args.sample ?? 0.4);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else out[key] = argv[++i];
  }
  return out;
}

/* ── Geometry ── */

const R = 6371.0088;
const rad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in km between two [lng, lat] points. Same formula as the map client. */
function haversineKm(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function lineKm(coords) {
  let km = 0;
  for (let i = 1; i < coords.length; i++) km += haversineKm(coords[i - 1], coords[i]);
  return km;
}

/** Douglas-Peucker on a local flat projection (metres). Iterative, so long lines can't blow the stack. */
function simplify(coords, toleranceM) {
  if (coords.length < 3) return coords;
  const lat0 = rad(coords[0][1]);
  const pts = coords.map(([lng, lat]) => [rad(lng) * Math.cos(lat0) * R * 1000, rad(lat) * R * 1000]);
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  const stack = [[0, coords.length - 1]];
  const tol2 = toleranceM * toleranceM;

  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a];
    const dx = pts[b][0] - ax;
    const dy = pts[b][1] - ay;
    const len2 = dx * dx + dy * dy;
    let worst = -1;
    let worstD = tol2;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - ax;
      const py = pts[i][1] - ay;
      const t = len2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > worstD) {
        worstD = d;
        worst = i;
      }
    }
    if (worst > 0) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  return coords.filter((_, i) => keep[i]);
}

function round5(coords) {
  const out = [];
  for (const [lng, lat] of coords) {
    const p = [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  return out;
}

/** `count` points evenly spaced along the distance run, first and last included. `gapAt` (if any) adds no distance. */
function sampleLine(coords, count, gapAt) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) {
    cum.push(cum[i - 1] + (i === gapAt ? 0 : haversineKm(coords[i - 1], coords[i])));
  }
  const total = cum[cum.length - 1];
  const out = [];
  let seg = 1;
  for (let n = 0; n < count; n++) {
    const target = (total * n) / (count - 1);
    while (seg < coords.length - 1 && cum[seg] < target) seg++;
    const span = cum[seg] - cum[seg - 1];
    const t = span ? (target - cum[seg - 1]) / span : 0;
    const a = coords[seg - 1];
    const b = coords[seg];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/* ── Network ── */

/** GET with a pause after each real request, a slow retry when rate-limited, and an on-disk cache. */
async function getJson(url, { pauseMs = 1200, cache = true } = {}) {
  const file = resolve(CACHE_DIR, createHash("sha1").update(url).digest("hex") + ".json");
  if (cache && !args.fresh && existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));

  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
    if (res.ok) {
      const data = await res.json();
      if (cache) {
        mkdirSync(CACHE_DIR, { recursive: true });
        writeFileSync(file, JSON.stringify(data));
      }
      await sleep(pauseMs);
      return data;
    }
    if (attempt >= 8 || (res.status !== 429 && res.status < 500)) {
      throw new Error(`${res.status} ${res.statusText} for ${url.slice(0, 120)}`);
    }
    const wait = res.status === 429 ? 65_000 : 5000 * attempt;
    console.log(`  ${res.status} from ${new URL(url).host}, waiting ${wait / 1000}s…`);
    await sleep(wait);
  }
}

async function elevations(points) {
  const out = [];
  for (let i = 0; i < points.length; i += 100) {
    const chunk = points.slice(i, i + 100);
    const lat = chunk.map((p) => p[1].toFixed(5)).join(",");
    const lng = chunk.map((p) => p[0].toFixed(5)).join(",");
    const data = await getJson(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lng}`, {
      pauseMs: 4000,
    });
    if (!Array.isArray(data.elevation) || data.elevation.length !== chunk.length) {
      throw new Error("Unexpected elevation response");
    }
    out.push(...data.elevation.map((e) => Math.max(0, Math.round(e))));
    if (out.length % 500 === 0 || out.length === points.length) console.log(`  heights ${out.length}/${points.length}`);
  }
  return out;
}

/* ── Input ── */

/** The day's running parts in order, plus the ferry crossing between them (at most one a day). */
function readDays(file) {
  const { features } = JSON.parse(readFileSync(file, "utf8"));
  return ROUTE.map(({ day }) => {
    const own = features.filter((f) => f.properties.day === day);
    const parts = own.filter((f) => !f.properties.ferry).map((f) => f.geometry.coordinates);
    const ferry = own.find((f) => f.properties.ferry)?.geometry.coordinates;
    if (parts.length !== (ferry ? 2 : 1)) throw new Error(`Day ${day}: expected one line, or two around a ferry`);
    return { parts, ferry };
  });
}

/* ── Build ── */

async function build() {
  const input = typeof args.input === "string" ? resolve(args.input) : resolve(ROOT, "scripts/route-proposed.geojson");
  console.log(`Using ${input}`);
  const days = readDays(input);

  const stages = [];
  let startKm = 0;
  let pointCount = 0;
  for (let i = 0; i < ROUTE.length; i++) {
    const parts = days[i].parts.map((p) => round5(simplify(p, TOLERANCE_M)));
    const coords = parts.flat();
    const km = parts.reduce((sum, p) => sum + lineKm(p), 0);
    const gap = days[i].ferry && { at: parts[0].length, via: days[i].ferry.slice(1, -1) };
    const sampleCount = Math.max(2, Math.ceil(km / SAMPLE_KM) + 1);
    stages.push({ day: ROUTE[i].day, startKm, km, coords, gap, samples: sampleLine(coords, sampleCount, gap?.at) });
    console.log(`  day ${String(ROUTE[i].day).padStart(2)}  ${ROUTE[i].from} → ${ROUTE[i].to}: ${km.toFixed(1)} km`);
    startKm += km;
    pointCount += coords.length;
  }

  let heights = null;
  if (!args["no-elevation"]) {
    console.log("Looking up heights (Open-Meteo)…");
    heights = await elevations(stages.flatMap((s) => s.samples));
  }

  const km3 = (n) => Math.round(n * 1000) / 1000;
  let offset = 0;
  const outStages = stages.map((s) => {
    const ele = heights ? heights.slice(offset, offset + s.samples.length) : s.samples.map(() => 0);
    offset += s.samples.length;
    return { day: s.day, startKm: km3(s.startKm), km: km3(s.km), coords: s.coords, gap: s.gap, ele };
  });

  const meta = {
    generatedAt: new Date().toISOString(),
    source: basename(input),
    totalKm: km3(startKm),
  };
  // `gap`: a ferry. coords[gap.at - 1] to coords[gap.at] is not run and adds no km; `via` shapes the crossing.
  // `ele` holds heights in metres, evenly spaced along each stage from its start to its end.
  const track = { ...meta, stages: outStages };
  const index = { ...meta, stages: outStages.map(({ day, startKm, km }) => ({ day, startKm, km })) };

  const trackJson = JSON.stringify(track);
  writeFileSync(resolve(DATA_DIR, "routeTrack.json"), trackJson + "\n");
  writeFileSync(resolve(DATA_DIR, "routeTrackIndex.json"), JSON.stringify(index, null, 2) + "\n");

  console.log(
    `\nWrote routeTrack.json: ${meta.totalKm} km, ${pointCount} points, ${(trackJson.length / 1024).toFixed(0)} KB` +
      "\nWrote routeTrackIndex.json",
  );
}

await build();
