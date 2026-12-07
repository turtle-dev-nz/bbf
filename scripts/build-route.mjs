#!/usr/bin/env node
/**
 * Builds the planned-route track for the live run map.
 *
 *   node scripts/build-route.mjs                     route every stage with the OSM walking router
 *   node scripts/build-route.mjs --input route.gpx   use the crew's own GPX / GeoJSON instead of the router
 *   node scripts/build-route.mjs --verify            compare the coordinate table with Nominatim; writes nothing
 *
 * Options:
 *   --tolerance 20     Douglas-Peucker tolerance in metres
 *   --sample 0.4       elevation sample spacing in km
 *   --no-elevation     skip the Open-Meteo lookups (heights become 0)
 *   --foot-only        never fall back to the road router (see routeStage)
 *   --fresh            ignore cached router / height responses (kept in the system temp folder)
 *
 * Output (committed, both in src/events/sams-big-brain-run/data/):
 *   routeTrack.json       the line and elevation samples per stage. Loaded by the lazy map chunk only.
 *   routeTrackIndex.json  per-stage start/length in km along the line. Tiny; safe for the main bundle.
 *
 * The Garmin proxy must snap positions to the SAME routeTrack.json, so `progressKm` means the same
 * thing on both sides. Re-run this and redeploy both whenever the route changes.
 *
 * Needs Node 22.18+ (imports route.ts directly). No dependencies. All services are free and keyless;
 * requests are spaced out, so a first full run takes several minutes.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ROUTE } from "../src/events/sams-big-brain-run/data/route.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = resolve(ROOT, "src/events/sams-big-brain-run/data");
const USER_AGENT = "route-build-script/1.0";
const CACHE_DIR = resolve(tmpdir(), "route-build-cache");
/** The walking router sometimes detours a long way round a highway. Past this ratio, use the road router's line. */
const FOOT_DETOUR_LIMIT = 1.2;

/* ─────────────────────────────────────────
   Coordinates for every stage endpoint and "via" town, as [longitude, latitude].
   The router snaps each one to the nearest way, so town-centre accuracy is enough.
   Checked against Nominatim (run with --verify to repeat the check).
───────────────────────────────────────── */
const PLACES = {
  "Cape Reinga": [172.6806, -34.4288], // car park at the end of SH1, start of the lighthouse path
  "Te Kao": [172.9668, -34.6533],
  Awanui: [173.2564, -35.0478],

  // APPROXIMATE, PLEASE CONFIRM: Mākene Road, near Mangamuka, where the Raetea Forest track comes out.
  // This is OpenStreetMap's point for the road itself; the real day 3 finish could be anywhere along it.
  "Mākene Road": [173.5117, -35.2129],

  Kaikohe: [173.7997, -35.4075],
  Titoki: [174.0632, -35.7335],
  Whangārei: [174.3237, -35.7251],
  Waipū: [174.4463, -35.9843],
  Kaiwaka: [174.4443, -36.1617],
  Warkworth: [174.6625, -36.3985],
  Puhoi: [174.6597, -36.5108],
  Devonport: [174.7955, -36.8331], // ferry terminal
  Auckland: [174.7672, -36.8428], // downtown ferry terminal; day 10 starts here after the ferry
  Pukekohe: [174.9013, -37.2015],
  Rangiriri: [175.1305, -37.4287],
  Hamilton: [175.2793, -37.787],
  Ōtorohanga: [175.2103, -38.1877],
  "Te Kūiti": [175.1652, -38.3345],

  // APPROXIMATE, PLEASE CONFIRM: Kopaki, a rural locality on SH30 south-east of Te Kūiti.
  // No town centre; this is within about 1 km of OpenStreetMap's point for the locality.
  Kopaki: [175.2664, -38.4884],

  Ongarue: [175.2836, -38.7137],
  Taumarunui: [175.262, -38.8833],
  Owhango: [175.379, -38.999],
  "National Park": [175.3985, -39.1745],
  Horopito: [175.383, -39.344],

  // APPROXIMATE, PLEASE CONFIRM: Rangiwaea, taken as Rangiwaea Junction on Turakina Valley Road
  // (Rangitīkei District, between Ohakune and Taihape). Other places share the name, e.g. Rangiwaea Island.
  Rangiwaea: [175.5777, -39.5549],

  Hunterville: [175.5683, -39.9363],
  Marton: [175.3783, -40.0692],
  Bulls: [175.3846, -40.1745],
  Foxton: [175.2853, -40.4718],
  Ōtaki: [175.1512, -40.7583],
  "Te Horo": [175.1234, -40.8084],
  Paekākāriki: [174.9553, -40.986],
  "Pukerua Bay": [174.8893, -41.033],
  Porirua: [174.8405, -41.1337],
  Wellington: [174.7787, -41.2847], // waterfront; the exact finish line is not published yet
};

/** Search hints for --verify, where the bare name is ambiguous. */
const VERIFY_QUERY = {
  "Cape Reinga": "Cape Reinga Lighthouse",
  "Mākene Road": "Makene Road",
  Titoki: "Titoki, Whangarei District",
  Devonport: "Devonport Ferry Terminal, Auckland",
  Auckland: "Downtown Ferry Terminal, Auckland",
  Kopaki: "Kopaki, Waitomo District",
  Rangiwaea: "Rangiwaea Junction",
  "National Park": "National Park, Ruapehu District",
  Bulls: "Bulls, Rangitikei District",
  Wellington: "Wellington Railway Station",
};

const args = parseArgs(process.argv.slice(2));
const TOLERANCE_M = Number(args.tolerance ?? 20);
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

/** `count` points evenly spaced along the line, first and last included. */
function sampleLine(coords, count) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + haversineKm(coords[i - 1], coords[i]));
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

function place(name) {
  const p = PLACES[name];
  if (!p) throw new Error(`No coordinates for "${name}". Add it to PLACES in scripts/build-route.mjs.`);
  return p;
}

/** "via Waipū" in a stage note becomes a waypoint, if the town is in the table. */
function viaPoints(stage) {
  const m = /^via (.+)$/.exec(stage.note ?? "");
  return m && PLACES[m[1]] ? [PLACES[m[1]]] : [];
}

async function osrm(profile, stage) {
  const points = [place(stage.from), ...viaPoints(stage), place(stage.to)];
  const path = points.map((p) => p.join(",")).join(";");
  const mode = profile === "foot" ? "foot" : "driving";
  const url = `https://routing.openstreetmap.de/routed-${profile}/route/v1/${mode}/${path}?overview=full&geometries=geojson`;
  const data = await getJson(url);
  if (data.code !== "Ok" || !data.routes?.[0]) throw new Error(`Router failed for day ${stage.day}: ${data.code}`);
  return data.routes[0].geometry.coordinates;
}

/**
 * Walking route for the stage. Where the walking router goes more than 20% further than the road
 * router (it avoids some highway sections Sam will most likely run beside), the road line is used
 * instead and the stage is reported, so a human can check it. Pass --foot-only to switch this off.
 */
async function routeStage(stage) {
  const foot = await osrm("foot", stage);
  if (args["foot-only"]) return { coords: foot, router: "foot" };
  const car = await osrm("car", stage);
  return lineKm(foot) > lineKm(car) * FOOT_DETOUR_LIMIT
    ? { coords: car, router: "road" }
    : { coords: foot, router: "foot" };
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

/* ── Optional GPX / GeoJSON input ── */

function readLines(file) {
  const text = readFileSync(file, "utf8");
  if (extname(file).toLowerCase() === ".gpx") {
    // One line per <trkseg> (or <rte>); attribute order varies between exporters.
    const blocks = text.match(/<(trkseg|rte)[\s>][\s\S]*?<\/\1>/g) ?? [];
    return blocks
      .map((block) =>
        [...block.matchAll(/<(?:trkpt|rtept)\b([^>]*)>/g)].map((m) => {
          const lat = /\blat="([^"]+)"/.exec(m[1]);
          const lon = /\blon="([^"]+)"/.exec(m[1]);
          return [Number(lon?.[1]), Number(lat?.[1])];
        }),
      )
      .filter((l) => l.length > 1);
  }
  const lines = [];
  const visit = (g) => {
    if (!g) return;
    if (g.type === "FeatureCollection") g.features.forEach((f) => visit(f.geometry));
    else if (g.type === "Feature") visit(g.geometry);
    else if (g.type === "GeometryCollection") g.geometries.forEach(visit);
    else if (g.type === "LineString") lines.push(g.coordinates.map((c) => [c[0], c[1]]));
    else if (g.type === "MultiLineString") g.coordinates.forEach((l) => lines.push(l.map((c) => [c[0], c[1]])));
  };
  visit(JSON.parse(text));
  return lines;
}

/**
 * One line per day is used as-is. Anything else is joined up and cut at the point nearest each
 * stage's start and end town, in order (so the Devonport to Auckland ferry gap is dropped).
 */
function stagesFromInput(file) {
  const lines = readLines(file);
  if (!lines.length) throw new Error(`No track found in ${file}`);
  if (lines.length === ROUTE.length) return lines;

  const all = lines.flat();
  const nearestFrom = (target, start) => {
    let best = start;
    let bestD = Infinity;
    for (let i = start; i < all.length; i++) {
      const d = haversineKm(all[i], target);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD > 5) console.warn(`  warning: track is ${bestD.toFixed(1)} km from a stage town; check the PLACES table`);
    return best;
  };

  let cursor = 0;
  return ROUTE.map((stage) => {
    const a = nearestFrom(place(stage.from), cursor);
    const b = nearestFrom(place(stage.to), a + 1);
    cursor = b;
    return all.slice(a, b + 1);
  });
}

/* ── Modes ── */

async function verify() {
  console.log("Comparing PLACES with Nominatim (1 request per second)…\n");
  for (const [name, coord] of Object.entries(PLACES)) {
    const q = encodeURIComponent(`${VERIFY_QUERY[name] ?? name}, New Zealand`);
    const hits = await getJson(
      `https://nominatim.openstreetmap.org/search?q=${q}&format=jsonv2&limit=1&countrycodes=nz`,
      { cache: false },
    );
    if (!hits.length) {
      console.log(`${name.padEnd(16)} no result`);
      continue;
    }
    const hit = [Number(hits[0].lon), Number(hits[0].lat)];
    const km = haversineKm(coord, hit);
    console.log(
      `${name.padEnd(16)} ${km.toFixed(1).padStart(6)} km off  [${hit[0].toFixed(4)}, ${hit[1].toFixed(4)}]  ` +
        hits[0].display_name.slice(0, 70) +
        (km > 3 ? "  <-- CHECK" : ""),
    );
  }
}

async function build() {
  const input = typeof args.input === "string" ? resolve(args.input) : null;
  let raw;
  if (input) {
    console.log(`Using ${input}`);
    raw = stagesFromInput(input);
  } else {
    console.log("Routing each stage with the OSM walking router…");
    raw = [];
    for (const stage of ROUTE) {
      const { coords, router } = await routeStage(stage);
      console.log(
        `  day ${String(stage.day).padStart(2)}  ${stage.from} → ${stage.to}: ` +
          `${lineKm(coords).toFixed(1)} km routed, ~${stage.km} km planned` +
          (router === "road" ? "   (road router used: walking route was a long detour, CHECK)" : ""),
      );
      raw.push(coords);
    }
  }

  const stages = [];
  let startKm = 0;
  let pointCount = 0;
  for (let i = 0; i < ROUTE.length; i++) {
    const coords = round5(simplify(raw[i], TOLERANCE_M));
    const km = lineKm(coords);
    const sampleCount = Math.max(2, Math.ceil(km / SAMPLE_KM) + 1);
    stages.push({ day: ROUTE[i].day, startKm, km, coords, samples: sampleLine(coords, sampleCount) });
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
    return { day: s.day, startKm: km3(s.startKm), km: km3(s.km), coords: s.coords, ele };
  });

  const meta = {
    generatedAt: new Date().toISOString(),
    source: input ? "file" : "osm-router",
    totalKm: km3(startKm),
  };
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

await (args.verify ? verify() : build());
