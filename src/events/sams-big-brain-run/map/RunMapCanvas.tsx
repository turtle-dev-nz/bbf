import { useEffect, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type PaddingOptions,
} from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { FaFlag, FaFlagCheckered } from "react-icons/fa6";
import { ROUTE } from "../data/route";
import { formatNzTime } from "../live/liveData";
import { estimateArrival, type EtaModel, type EtaReading } from "./eta";
import {
  loadMapStyle,
  MAP_COLOURS as C,
  TERRAIN_EXAGGERATION,
  TERRAIN_EXAGGERATION_DAY,
  TERRAIN_SOURCE,
} from "./mapStyle";
import { attachOrbitControls } from "./orbitControls";
import { BOUNDS, STAGES, linesUpTo, pointAtKm, stageByDay, stageLines, type LngLat, type TrackStage } from "./routeGeometry";
import type { MapView, MarkerMode } from "./mapTypes";

setWorkerUrl(workerUrl);

type Props = {
  /** Element the map lives in. Changing it moves the same map (inline preview <-> full screen). */
  host: HTMLElement;
  /** False for the inline preview: every gesture is off, so the page scrolls straight past. */
  interactive: boolean;
  /** How far the bold line is drawn, km along the planned route */
  progressKm: number;
  marker: MarkerMode;
  /** Stage whose start marker is ringed (selected, or the active day in planned mode) */
  highlightDay: number | null;
  /** Day picked in full screen: the camera flies to that stage, tilted and side-on */
  selectedDay: number | null;
  view: MapView;
  /** Bump to re-apply the current view (e.g. tapping "Follow Sam" again after panning away) */
  viewNonce: number;
  threeD: boolean;
  padding: PaddingOptions;
  /** A point being inspected on the elevation profile, km along the route */
  scrubKm: number | null;
  /** Arrival-time model for today's leg while Sam is running: a tap on that leg shows an ETA */
  eta: EtaModel | null;
  reducedMotion: boolean;
  label: string;
  onSelectDay: (day: number | null) => void;
  onUserMove: () => void;
  onReady: () => void;
  onFail: () => void;
};

/** How far the camera may wander: New Zealand and a margin of sea, no further. */
const NZ_BOUNDS: [LngLat, LngLat] = [
  [161, -50],
  [185, -31],
];
const MIN_ZOOM = 4;
const MAX_ZOOM = 16.5;
/** Low camera: close-ups sit at 65 to 70 degrees of tilt, with a little room beyond. */
const MAX_PITCH = 72;
/** Closest a day close-up frames itself, and the zoom for following Sam (full screen / inline) */
const DAY_MAX_ZOOM = 15;
const FOLLOW_ZOOM = 13;
const FOLLOW_ZOOM_INLINE = 10.4;

const SRC_PLANNED = "bbr-planned";
const SRC_DONE = "bbr-done";
const SRC_TOWNS = "bbr-towns";
const SRC_FOCUS = "bbr-focus";
const SRC_LEG = "bbr-leg";

/** Tilt for a day close-up and for following Sam: low, so the climbs read as hills. */
const DAY_PITCH = 66;
const FOLLOW_PITCH = 65;
const FOLLOW_PITCH_INLINE = 50;
/** Tilt the 3D toggle sets while exploring freely */
const FREE_PITCH = 65;
/** "Whole route" and the zoom-out button frame all of the North Island, not just the route. */
const NORTH_ISLAND: [LngLat, LngLat] = [
  [172.6, -41.65],
  [178.6, -34.38],
];

/** Compass bearing in degrees from a to b (0 = north, 90 = east). */
function bearingDeg(a: LngLat, b: LngLat): number {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return (Math.atan2(y, x) * 180) / Math.PI;
}
const rad = (d: number) => (d * Math.PI) / 180;

/**
 * Camera bearing for a stage close-up. The stage's overall direction is turned to run left to
 * right across the screen, so the camera looks at the day side-on: the climbs show as height,
 * and the line reads the same way as the elevation profile (start left, finish right).
 * A stage that ends near where it starts uses its farthest point for the direction.
 */
function sideOnBearing(stage: TrackStage): number {
  const a = stage.coords[0];
  let b = stage.coords[stage.coords.length - 1];
  const d = (p: LngLat) => (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2;
  if (d(b) < 1e-4) b = stage.coords.reduce((far, p) => (d(p) > d(far) ? p : far), a);
  const bearing = bearingDeg(a, b) - 90;
  return ((bearing + 540) % 360) - 180;
}

function stageBounds(stage: TrackStage): [LngLat, LngLat] {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const [lng, lat] of stage.coords) {
    w = Math.min(w, lng);
    e = Math.max(e, lng);
    s = Math.min(s, lat);
    n = Math.max(n, lat);
  }
  return [
    [w, s],
    [e, n],
  ];
}

function focusData(day: number | null) {
  const stage = day == null ? undefined : stageByDay(day);
  return { type: "FeatureCollection" as const, features: stage ? stageLines(stage).map(lineFeature) : [] };
}

const lineFeature = (coordinates: LngLat[]) => ({
  type: "Feature" as const,
  properties: {},
  geometry: { type: "LineString" as const, coordinates },
});

function plannedData() {
  return { type: "FeatureCollection" as const, features: STAGES.flatMap((s) => stageLines(s).map(lineFeature)) };
}

/** Crossings that aren't run: the ferry from Devonport to Auckland, part-way through day 9. */
function gapData() {
  const features = STAGES.flatMap(({ coords, gap }) =>
    gap ? [lineFeature([coords[gap.at - 1], ...gap.via, coords[gap.at]])] : [],
  );
  return { type: "FeatureCollection" as const, features };
}

function doneData(progressKm: number) {
  return { type: "FeatureCollection" as const, features: linesUpTo(progressKm).map(lineFeature) };
}

/** The finish marker's `day`: one past the last, so marker n + 1 is always where day n ends. */
const FINISH_DAY = STAGES.length + 1;

/** One marker where each day starts, numbered with that day, plus the finish. Done once Sam has set off from it. */
function townData(progressKm: number) {
  const point = (coordinates: LngLat, properties: Record<string, string | number | boolean>) => ({
    type: "Feature" as const,
    properties,
    geometry: { type: "Point" as const, coordinates },
  });
  const features = STAGES.map((s, i) =>
    point(s.coords[0], {
      kind: i === 0 ? "start" : "town",
      day: s.day,
      name: ROUTE.find((r) => r.day === s.day)?.from ?? "",
      done: progressKm > s.startKm + 0.05,
    }),
  );
  const last = STAGES[STAGES.length - 1];
  features.push(
    point(last.coords[last.coords.length - 1], {
      kind: "finish",
      day: FINISH_DAY,
      name: ROUTE[ROUTE.length - 1].to,
      done: progressKm >= last.startKm + last.km - 0.05,
    }),
  );
  return { type: "FeatureCollection" as const, features };
}

/** Flags beside the start and finish markers, drawn at twice their size on the map so they stay sharp. */
const FLAGS = { "bbr-flag-start": FaFlag, "bbr-flag-finish": FaFlagCheckered };
const FLAG_PX = 18;

/** Turns the react-icons flags into map images: navy, with a white edge like the labels. */
async function addFlagImages(map: MapLibreMap) {
  await Promise.all(
    Object.entries(FLAGS).map(async ([id, Icon]) => {
      const holder = document.createElement("div");
      const root = createRoot(holder);
      flushSync(() => root.render(<Icon size={FLAG_PX * 2} color={C.navy} />));
      const svg = holder.querySelector("svg")!;
      svg.style.overflow = "visible";
      // Room for the white edge, which is drawn behind the icon.
      const [, , w, h] = svg.getAttribute("viewBox")!.split(" ").map(Number);
      svg.setAttribute("viewBox", `-40 -40 ${w + 80} ${h + 80}`);
      svg.setAttribute("stroke", C.white);
      svg.setAttribute("stroke-width", "72");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("paint-order", "stroke");
      const image = new Image(FLAG_PX * 2, FLAG_PX * 2);
      image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
      root.unmount();
      await image.decode();
      map.addImage(id, image, { pixelRatio: 2 });
    }),
  );
}

function addRouteLayers(map: MapLibreMap, progressKm: number) {
  // Under the place labels, so town names stay readable over the line.
  const beforeId = map.getLayer("label_water") ? "label_water" : undefined;
  const width = (a: number, b: number) => ["interpolate", ["linear"], ["zoom"], 5, a, 12, b, 16, b * 1.6] as never;
  const round = { "line-cap": "round", "line-join": "round" } as const;
  const line = (id: string, source: string, paint: Record<string, unknown>, layout: object = round) =>
    map.addLayer({ id, type: "line", source, layout, paint } as never, beforeId);

  map.addSource(SRC_PLANNED, { type: "geojson", data: plannedData() });
  map.addSource("bbr-gaps", { type: "geojson", data: gapData() });
  map.addSource(SRC_DONE, { type: "geojson", data: doneData(progressKm) });
  map.addSource(SRC_TOWNS, { type: "geojson", data: townData(progressKm) });
  map.addSource(SRC_FOCUS, { type: "geojson", data: focusData(null) });
  map.addSource(SRC_LEG, { type: "geojson", data: focusData(null) });

  // Still to run: navy dashes on a soft white edge, so they hold up over bush and hillshade.
  line("bbr-gaps", "bbr-gaps", { "line-color": C.navy, "line-opacity": 0.6, "line-width": 1.6, "line-dasharray": [0.1, 2.5] });
  line("bbr-planned-casing", SRC_PLANNED, { "line-color": C.white, "line-opacity": 0.75, "line-width": width(3.4, 5) });
  line(
    "bbr-planned",
    SRC_PLANNED,
    { "line-color": C.navy, "line-opacity": 0.8, "line-width": width(1.6, 2.6), "line-dasharray": [2, 1.6] },
    { "line-join": "round" },
  );
  // Run so far: bold orange with a white edge, the strongest thing on the map.
  line("bbr-done-casing", SRC_DONE, { "line-color": C.white, "line-width": width(6, 10) });
  line("bbr-done", SRC_DONE, { "line-color": C.accent, "line-width": width(3.6, 6.4) });
  // The picked day: orange too, over the rest of the run (which dims while a day is picked).
  line("bbr-focus-casing", SRC_FOCUS, { "line-color": C.white, "line-width": width(6.5, 11) });
  line("bbr-focus", SRC_FOCUS, { "line-color": C.accent, "line-width": width(4, 7) });
  // Today's leg, invisible and wide: what a tap for an arrival estimate has to land on.
  line("bbr-leg-hit", SRC_LEG, { "line-color": C.navy, "line-opacity": 0, "line-width": 28 });

  const isEnd = ["in", ["get", "kind"], ["literal", ["start", "finish"]]] as never;
  const isFinish = ["==", ["get", "kind"], "finish"] as never;
  const done = ["get", "done"] as never;
  map.addLayer({
    id: "bbr-town-ring",
    type: "circle",
    source: SRC_TOWNS,
    filter: ["==", ["get", "day"], -1],
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 4.5, 8, 7, 15, 12, 19],
      "circle-color": C.accentLight,
      "circle-opacity": 0.25,
      "circle-stroke-color": C.accent,
      "circle-stroke-width": 2.5,
    },
  });
  // Days not started yet: navy. Started or done: orange. White number on both.
  map.addLayer({
    id: "bbr-towns",
    type: "circle",
    source: SRC_TOWNS,
    filter: ["!", isEnd],
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 4.5, 2.6, 5.6, 5.5, 7, 9, 12, 12],
      "circle-color": ["case", done, C.accent, C.navy],
      "circle-stroke-color": C.white,
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 4.5, 1, 7, 2],
    },
  });
  map.addLayer({
    id: "bbr-ends",
    type: "circle",
    source: SRC_TOWNS,
    filter: isEnd,
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 4.5, 5.5, 7, 10, 12, 13],
      "circle-color": ["case", done, C.accent, C.navy],
      "circle-stroke-color": C.white,
      "circle-stroke-width": 2.5,
    },
  });
  // Day numbers. Every marker gets one (hidden on the finish, and below z5.4) so each
  // claims the space around it at every zoom and the base map's town names step aside.
  map.addLayer({
    id: "bbr-town-num",
    type: "symbol",
    source: SRC_TOWNS,
    layout: {
      "text-field": ["case", isFinish, "00", ["to-string", ["get", "day"]]],
      "text-font": ["Noto Sans Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 4, 6, 5.4, 7.5, 7, 11, 12, 13],
      // Always drawn, and it claims the space around the marker so town names step aside.
      "text-allow-overlap": true,
      "text-padding": ["interpolate", ["linear"], ["zoom"], 5.4, 3, 7, 7, 12, 9],
    },
    paint: {
      "text-color": C.white,
      "text-opacity": ["step", ["zoom"], 0, 5.4, ["case", isFinish, 0, 1]],
    },
  });
  map.addLayer({
    id: "bbr-end-label",
    type: "symbol",
    source: SRC_TOWNS,
    filter: isEnd,
    layout: {
      // Marker, then its flag, then the words; the flag steps out as the marker grows.
      "icon-image": ["case", isFinish, "bbr-flag-finish", "bbr-flag-start"],
      "icon-anchor": "left",
      "icon-offset": ["interpolate", ["linear"], ["zoom"], 4.5, ["literal", [11, 0]], 12, ["literal", [19, 0]]],
      "icon-allow-overlap": true,
      "text-field": [
        "concat",
        ["case", isFinish, "FINISH", "START"],
        "\n",
        ["get", "name"],
      ],
      "text-font": ["Noto Sans Bold"],
      "text-size": 11.5,
      "text-letter-spacing": 0.14,
      "text-line-height": 1.25,
      "text-anchor": "left",
      // The finish label drops below its marker, clear of the base map's own "Wellington".
      "text-offset": [
        "interpolate",
        ["linear"],
        ["zoom"],
        4.5,
        ["case", isFinish, ["literal", [2.8, 1.3]], ["literal", [2.8, 0]]],
        12,
        ["case", isFinish, ["literal", [3.5, 1.3]], ["literal", [3.5, 0]]],
      ],
      "text-allow-overlap": true,
    },
    paint: { "text-color": C.navy, "text-halo-color": C.white, "text-halo-width": 2 },
  });

  // The start and finish labels name their towns; drop the base map's own label for them.
  const ends = ["literal", [ROUTE[0].from, ...ROUTE[ROUTE.length - 1].to.split(", ")]];
  for (const id of ["label_city", "label_town", "label_village"]) {
    const filter = map.getFilter(id);
    if (filter) map.setFilter(id, ["all", filter, ["!", ["in", ["get", "name"], ends]]] as never);
  }
}

/**
 * km along the route of the point on `stage` nearest a map location, measured on the ground
 * (local flat metres, fine over a day's leg). Done in map space, not on screen: with 3D terrain,
 * route points off screen have no ground height loaded and project to the wrong place, which
 * skewed the snap along long straight stretches.
 */
function snapToStage(stage: TrackStage, [lng, lat]: LngLat): number {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180); // km per degree of longitude here
  const ky = 110.57; // km per degree of latitude
  const local = (p: LngLat) => [(p[0] - lng) * kx, (p[1] - lat) * ky];
  let best = Infinity;
  let bestKm = stage.startKm;
  let [ax, ay] = local(stage.coords[0]);
  for (let i = 1; i < stage.coords.length; i++) {
    const [bx, by] = local(stage.coords[i]);
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    // The tap is the origin: the nearest point on this segment to it.
    const t = len2 > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
    const d = (ax + t * dx) ** 2 + (ay + t * dy) ** 2;
    if (d < best) {
      best = d;
      bestKm = stage.startKm + stage.cum[i - 1] + t * (stage.cum[i] - stage.cum[i - 1]);
    }
    ax = bx;
    ay = by;
  }
  return bestKm;
}

const clock = (ms: number) => formatNzTime(new Date(ms).toISOString());

/** What the arrival popup says. */
function etaHtml(r: EtaReading, place?: string): string {
  if (r.kind === "passed") {
    return `<p class="bbr-eta-time">Sam has passed here</p><p class="bbr-eta-note">He's already run this part of today's leg.</p>`;
  }
  if (r.kind === "near") {
    return (
      '<p class="bbr-eta-time">Sam is probably near here about now</p>' +
      `<p class="bbr-eta-note">Times this close aren't shown: his position is delayed for safety.</p>`
    );
  }
  const climb = r.climbM >= 20 ? `, with about ${Math.round(r.climbM / 10) * 10} m of climbing` : "";
  return (
    `<p class="bbr-eta-kicker">Estimated arrival${place ? ` · ${place}` : ""}</p>` +
    `<p class="bbr-eta-time">About ${clock(r.etaMs)}</p>` +
    `<p class="bbr-eta-window">Likely between ${clock(r.earliestMs)} and ${clock(r.latestMs)}, NZ time</p>` +
    `<p class="bbr-eta-note">${r.km.toFixed(1)} km past his last known position${climb}. Based on his pace today, allowing for hills and breaks.</p>`
  );
}

/** MapLibre's own gestures. Tilt and turn by drag are ours (orbitControls.ts), so dragRotate and touchPitch stay off. */
const HANDLERS = ["scrollZoom", "boxZoom", "dragPan", "keyboard", "doubleClickZoom", "touchZoomRotate"] as const;

/**
 * The MapLibre map. Built once; props only update its sources, camera and handlers.
 * Default export so it can be loaded with React.lazy (keeps MapLibre out of the main bundle).
 */
export default function RunMapCanvas(props: Props) {
  const { host, interactive, progressKm, marker, highlightDay, selectedDay, view, viewNonce, threeD, padding, scrubKm } =
    props;
  const { reducedMotion, label } = props;

  const mapRef = useRef<MapLibreMap | null>(null);
  const elRef = useRef<HTMLDivElement | null>(null);
  const samRef = useRef<Marker | null>(null);
  const scrubRef = useRef<Marker | null>(null);
  const etaPopup = useRef<Popup | null>(null);
  /** True when the next day pick came from a marker on the map (not the panel) */
  const mapPick = useRef(false);
  const [ready, setReady] = useState(false);

  // Latest props for the map's own event handlers, which are bound once.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  /* ── Build once ── */
  useEffect(() => {
    const el = document.createElement("div");
    el.className = "bbr-map-canvas";
    latest.current.host.appendChild(el);
    elRef.current = el;

    const controller = new AbortController();
    let map: MapLibreMap | null = null;
    let detachOrbit: (() => void) | null = null;

    loadMapStyle(controller.signal)
      .then((style) => {
        if (controller.signal.aborted) return;
        map = new MapLibreMap({
          container: el,
          style,
          bounds: BOUNDS,
          fitBoundsOptions: { padding: 40 },
          maxBounds: NZ_BOUNDS,
          minZoom: MIN_ZOOM,
          maxZoom: MAX_ZOOM,
          maxPitch: MAX_PITCH,
          attributionControl: false, // credited in our own markup beside the map
          dragRotate: false,
          touchPitch: false,
        });
        mapRef.current = map;
        // Wheel and trackpad zoom a little quicker than MapLibre's default, to get in close sooner.
        map.scrollZoom.setWheelZoomRate(1 / 320);
        map.scrollZoom.setZoomRate(1 / 70);
        detachOrbit = attachOrbitControls(map, {
          enabled: () => latest.current.interactive,
          onUserMove: () => latest.current.onUserMove(),
        });
        // Tile hiccups are routine; the map keeps what it has. Nothing to surface.
        map.on("error", () => {});

        map.on("load", async () => {
          if (!map) return;
          await addFlagImages(map).catch(() => {}); // a missing flag is no reason to lose the route
          if (controller.signal.aborted) return;
          addRouteLayers(map, latest.current.progressKm);
          setReady(true);
          latest.current.onReady();
        });

        /** Shows the arrival estimate for `km` along today's leg: boings in, or moves if already open. */
        const showEta = (eta: EtaModel, km: number, place?: string) => {
          if (!map) return;
          const at = pointAtKm(km);
          const html = etaHtml(estimateArrival(eta, km, Date.now()), place);
          // On a checkpoint, the pointer stands clear of the marker; on the line, just off it.
          const offset = place ? 20 : 8;
          if (etaPopup.current?.isOpen()) {
            // Already showing: it just moves to the new spot.
            etaPopup.current.setLngLat(at).setHTML(html).setOffset(offset);
            return;
          }
          // Appearing from nothing: it boings in (CSS), and the class comes off once that's played,
          // so later updates to the same popup don't replay it.
          const popup = new Popup({
            className: "bbr-eta-popup bbr-eta-popup--enter",
            maxWidth: "270px",
            offset,
            focusAfterOpen: false,
            // Our click handler decides: another tap on the leg moves it, a tap elsewhere closes it.
            closeOnClick: false,
          })
            .setLngLat(at)
            .setHTML(html)
            .addTo(map);
          const settled = (ev: AnimationEvent) => {
            // The pointer's quick fade ends first; wait for the popup body itself.
            if (!(ev.target as Element).classList.contains("maplibregl-popup-content")) return;
            popup.removeClassName("bbr-eta-popup--enter");
            popup.getElement().removeEventListener("animationend", settled);
          };
          popup.getElement().addEventListener("animationend", settled);
          etaPopup.current = popup;
        };

        map.on("click", (e) => {
          if (!map || !latest.current.interactive) return;
          const { x, y } = e.point;
          const eta = latest.current.eta;
          // Generous hit area: the markers are small and fingers are not.
          const hits = map.queryRenderedFeatures(
            [
              [x - 16, y - 16],
              [x + 16, y + 16],
            ],
            { layers: ["bbr-towns", "bbr-ends"] },
          );
          if (!hits.length) {
            // A tap on today's leg: an arrival estimate for that spot.
            const leg = eta && stageByDay(eta.day);
            const onLeg =
              leg &&
              map.queryRenderedFeatures(
                [
                  [x - 12, y - 12],
                  [x + 12, y + 12],
                ],
                { layers: ["bbr-leg-hit"] },
              ).length > 0;
            if (eta && leg && onLeg) {
              showEta(eta, snapToStage(leg, e.lngLat.toArray() as LngLat));
              return;
            }
            etaPopup.current?.remove();
            latest.current.onSelectDay(null);
            return;
          }
          const nearest = hits
            .map((f) => {
              const p = map!.project((f.geometry as unknown as { coordinates: LngLat }).coordinates);
              return { day: Number(f.properties.day), d: (p.x - x) ** 2 + (p.y - y) ** 2 };
            })
            .sort((a, b) => a.d - b.d)[0];
          // While he's running, today's target checkpoint gives its arrival estimate instead of
          // opening the day.
          if (eta && nearest.day === eta.day + 1) {
            showEta(eta, eta.legEndKm, ROUTE.find((r) => r.day === eta.day)?.to);
            return;
          }
          etaPopup.current?.remove();
          const day = Math.min(STAGES.length, nearest.day); // the finish marker opens the last day
          if (day !== latest.current.selectedDay) mapPick.current = true;
          latest.current.onSelectDay(day);
        });

        const pointer = (on: boolean) => () => {
          if (map) map.getCanvas().style.cursor = on && latest.current.interactive ? "pointer" : "";
        };
        for (const layer of ["bbr-towns", "bbr-ends"]) {
          map.on("mouseenter", layer, pointer(true));
          map.on("mouseleave", layer, pointer(false));
        }
        map.on("mousemove", "bbr-leg-hit", () => {
          if (map && latest.current.interactive && latest.current.eta) map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "bbr-leg-hit", pointer(false));

        // A drag, pinch or wheel by the visitor (not our own camera moves) leaves the preset view.
        const userMove = (e: { originalEvent?: unknown }) => {
          if (e.originalEvent) latest.current.onUserMove();
        };
        map.on("dragstart", userMove);
        map.on("zoomstart", userMove);
        map.on("rotatestart", userMove);
        map.on("pitchstart", userMove);
      })
      .catch(() => {
        if (!controller.signal.aborted) latest.current.onFail(); // no WebGL, most likely
      });

    return () => {
      controller.abort();
      samRef.current?.remove();
      scrubRef.current?.remove();
      etaPopup.current?.remove();
      samRef.current = scrubRef.current = null;
      detachOrbit?.();
      map?.remove();
      mapRef.current = null;
      el.remove();
      elRef.current = null;
    };
  }, []);

  /* ── Move between the inline slot and the full-screen overlay ── */
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    if (el.parentElement !== host) host.appendChild(el);
    mapRef.current?.resize();
  }, [host]);

  /* ── Gestures: all off inline, all on in full screen ── */
  useEffect(() => {
    const map = mapRef.current;
    const el = elRef.current;
    if (el) el.inert = !interactive;
    if (!map || !ready) return;
    for (const name of HANDLERS) {
      if (interactive) map[name].enable();
      else map[name].disable();
    }
    const canvas = map.getCanvas();
    canvas.tabIndex = interactive ? 0 : -1;
    canvas.setAttribute("aria-label", label);
    if (!interactive) return;
    // Compass: shows the turn and tilt; a tap puts north back up and lays the map flat.
    const compass = new NavigationControl({ showZoom: false, showCompass: true, visualizePitch: true });
    map.addControl(compass, "top-right");
    return () => {
      map.removeControl(compass);
    };
  }, [interactive, ready, label]);

  /* ── Route progress and town markers ── */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource(SRC_DONE) as GeoJSONSource | undefined)?.setData(doneData(progressKm));
    (map.getSource(SRC_TOWNS) as GeoJSONSource | undefined)?.setData(townData(progressKm));
  }, [progressKm, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setFilter("bbr-town-ring", ["==", ["get", "day"], highlightDay ?? -1]);
  }, [highlightDay, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const day = interactive ? selectedDay : null;
    (map.getSource(SRC_FOCUS) as GeoJSONSource | undefined)?.setData(focusData(day));
    // While a day is picked, the rest of the run steps back so that day leads.
    const dim = day == null ? 1 : 0.35;
    map.setPaintProperty("bbr-done", "line-opacity", dim);
    map.setPaintProperty("bbr-done-casing", "line-opacity", dim);
  }, [selectedDay, interactive, ready]);

  /* ── Today's leg, for arrival estimates (only while Sam is running, only in full screen) ── */
  const etaDay = interactive ? (props.eta?.day ?? null) : null;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource(SRC_LEG) as GeoJSONSource | undefined)?.setData(focusData(etaDay));
    etaPopup.current?.remove(); // a new leg, or none: an old estimate no longer applies
    etaPopup.current = null;
  }, [etaDay, ready]);

  /* ── Sam: placed by distance along the planned line, never by a GPS fix ── */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (marker === "none") {
      samRef.current?.remove();
      samRef.current = null;
      return;
    }
    if (!samRef.current) {
      const dot = document.createElement("div");
      dot.className = "bbr-map-sam";
      dot.innerHTML = '<span class="bbr-map-sam-pulse"></span><span class="bbr-map-sam-dot"></span>';
      samRef.current = new Marker({ element: dot }).setLngLat(pointAtKm(progressKm)).addTo(map);
    }
    samRef.current.setLngLat(pointAtKm(progressKm));
    samRef.current.getElement().classList.toggle("bbr-map-sam--live", marker === "live");
  }, [marker, progressKm, ready]);

  /* ── Dot that follows the elevation-profile scrubber ── */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (scrubKm == null) {
      scrubRef.current?.remove();
      scrubRef.current = null;
      return;
    }
    if (!scrubRef.current) {
      const dot = document.createElement("div");
      dot.className = "bbr-map-scrub";
      scrubRef.current = new Marker({ element: dot }).setLngLat(pointAtKm(scrubKm)).addTo(map);
    }
    scrubRef.current.setLngLat(pointAtKm(scrubKm));
  }, [scrubKm, ready]);

  /* ── 3D terrain ── */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const close = interactive && selectedDay != null;
    const exaggeration = close ? TERRAIN_EXAGGERATION_DAY : TERRAIN_EXAGGERATION;
    map.setTerrain(threeD ? { source: TERRAIN_SOURCE, exaggeration } : null);
  }, [threeD, ready, interactive, selectedDay]);

  /* ── Camera ── */
  const padKey = `${padding.top ?? 0},${padding.right ?? 0},${padding.bottom ?? 0},${padding.left ?? 0}`;
  const followKm = view === "follow" ? progressKm : null;
  const settled = useRef<HTMLElement | null>(null);
  const last3d = useRef(threeD);
  const lastDay = useRef<number | null>(null);
  const lastNonce = useRef(viewNonce);
  const lastPad = useRef(padKey);
  /** True while the camera is framing the selected day (until a view button or a new pick says otherwise) */
  const dayFocus = useRef(false);
  /** Picked from a marker on the map: the camera keeps the turn it had, rather than going side-on */
  const keptBearing = useRef<number | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    const toggled3d = last3d.current !== threeD;
    last3d.current = threeD;
    // Cut, don't glide, on first paint, when the map changes container, and for reduced motion.
    const animate = !reducedMotion && settled.current === host;
    const moved = settled.current !== host;
    settled.current = host;
    const duration = animate ? 1200 : 0;

    const day = interactive ? selectedDay : null;
    const dayChanged = lastDay.current !== day;
    lastDay.current = day;
    if (lastNonce.current !== viewNonce) dayFocus.current = false; // "Whole route" / "Follow Sam" pressed
    lastNonce.current = viewNonce;
    const padChanged = lastPad.current !== padKey;
    lastPad.current = padKey;
    if (dayChanged) {
      dayFocus.current = day != null;
      keptBearing.current = day != null && mapPick.current ? map.getBearing() : null;
      mapPick.current = false;
    }

    const stage = day == null ? undefined : stageByDay(day);
    // A new pick always flies there, even after panning; after that, re-frame (sheet opening,
    // 2D/3D toggle) only until the visitor moves the map themselves. Sam moving on (a new live
    // position) doesn't re-frame a day that's being looked at.
    if (stage && dayFocus.current) {
      if (!(dayChanged || moved || toggled3d || (view !== "free" && padChanged))) return;
      const [top, right, bottom, left] = padKey.split(",").map(Number);
      map.resize();
      map.setPadding({ top, right, bottom, left });
      // From the panel: turned side-on to the day. From a map marker: zoom in, but keep the turn.
      const bearing = keptBearing.current ?? (threeD ? sideOnBearing(stage) : 0);
      const pitch = threeD ? DAY_PITCH : 0;
      const fit = map.cameraForBounds(stageBounds(stage), { padding: 36, bearing });
      if (!fit) return;
      // Tilting pushes the far end of the stage back; pull out a touch so it stays in frame.
      const zoom = Math.min(DAY_MAX_ZOOM, (fit.zoom ?? 10) - (threeD ? 0.6 : 0));
      const camera = { center: fit.center, zoom, bearing, pitch };
      if (!animate) map.jumpTo(camera);
      else if (dayChanged) map.flyTo({ ...camera, duration: 2400, curve: 1.3, essential: false });
      else map.easeTo({ ...camera, duration });
      return;
    }

    if (view === "free" && !moved) {
      // The visitor is exploring: leave the camera alone. Only the 2D / 3D toggle changes the tilt.
      if (toggled3d) map.easeTo({ pitch: threeD ? FREE_PITCH : 0, bearing: threeD ? map.getBearing() : 0, duration });
      return;
    }

    const [top, right, bottom, left] = padKey.split(",").map(Number);
    map.resize();
    map.setPadding({ top, right, bottom, left });

    if (view === "follow" && followKm != null) {
      map.easeTo({
        center: pointAtKm(followKm + 2), // a little ahead of him, so the road to come is in view
        zoom: interactive ? FOLLOW_ZOOM : FOLLOW_ZOOM_INLINE,
        pitch: threeD ? (interactive ? FOLLOW_PITCH : FOLLOW_PITCH_INLINE) : 0,
        // North stays up: the route runs south the whole way, and an upside-down country is hard to read.
        bearing: 0,
        duration,
      });
    } else {
      map.fitBounds(NORTH_ISLAND, { padding: 24, pitch: 0, bearing: 0, duration, linear: true });
    }
  }, [ready, host, view, viewNonce, threeD, padKey, followKm, interactive, reducedMotion, selectedDay]);

  return null;
}
