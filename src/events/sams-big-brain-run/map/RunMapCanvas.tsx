import { useEffect, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
  type GeoJSONSource,
  type PaddingOptions,
} from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { ROUTE } from "../data/route";
import {
  loadMapStyle,
  MAP_COLOURS as C,
  TERRAIN_EXAGGERATION,
  TERRAIN_EXAGGERATION_DAY,
  TERRAIN_SOURCE,
} from "./mapStyle";
import { BOUNDS, STAGES, linesUpTo, pointAtKm, stageByDay, type LngLat, type TrackStage } from "./routeGeometry";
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
  /** Stage whose town marker is ringed (selected, or the active day in planned mode) */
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
  reducedMotion: boolean;
  label: string;
  onSelectDay: (day: number | null) => void;
  onUserMove: () => void;
  onReady: () => void;
  onFail: () => void;
};

const NZ_BOUNDS: [LngLat, LngLat] = [
  [158, -52],
  [188, -28],
];

const SRC_PLANNED = "bbr-planned";
const SRC_DONE = "bbr-done";
const SRC_TOWNS = "bbr-towns";
const SRC_FOCUS = "bbr-focus";

/** Tilt for a day close-up: steep enough to show the climbs, not so steep the far end vanishes. */
const DAY_PITCH = 62;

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
  return { type: "FeatureCollection" as const, features: stage ? [lineFeature(stage.coords)] : [] };
}

const lineFeature = (coordinates: LngLat[]) => ({
  type: "Feature" as const,
  properties: {},
  geometry: { type: "LineString" as const, coordinates },
});

function plannedData() {
  return { type: "FeatureCollection" as const, features: STAGES.map((s) => lineFeature(s.coords)) };
}

/** Straight links where one stage doesn't start where the last ended (the Devonport to Auckland ferry). */
function gapData() {
  const features = [];
  for (let i = 1; i < STAGES.length; i++) {
    const a = STAGES[i - 1].coords[STAGES[i - 1].coords.length - 1];
    const b = STAGES[i].coords[0];
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 0.002) features.push(lineFeature([a, b]));
  }
  return { type: "FeatureCollection" as const, features };
}

function doneData(progressKm: number) {
  return { type: "FeatureCollection" as const, features: linesUpTo(progressKm).map(lineFeature) };
}

/** One marker per stage finish (numbered with its day), plus the start. A finished day sits at its town. */
function townData(progressKm: number) {
  const point = (coordinates: LngLat, properties: Record<string, string | number | boolean>) => ({
    type: "Feature" as const,
    properties,
    geometry: { type: "Point" as const, coordinates },
  });
  const features = [point(STAGES[0].coords[0], { kind: "start", day: 0, name: ROUTE[0].from, done: progressKm > 0 })];
  STAGES.forEach((s, i) => {
    features.push(
      point(s.coords[s.coords.length - 1], {
        kind: i === STAGES.length - 1 ? "finish" : "town",
        day: s.day,
        name: ROUTE.find((r) => r.day === s.day)?.to ?? "",
        done: progressKm >= s.startKm + s.km - 0.05,
      }),
    );
  });
  return { type: "FeatureCollection" as const, features };
}

function addRouteLayers(map: MapLibreMap, progressKm: number) {
  // Under the place labels, so town names stay readable over the line.
  const beforeId = map.getStyle().layers.find((l) => l.type === "symbol" && l.id.startsWith("label_"))?.id;
  const width = (a: number, b: number) => ["interpolate", ["linear"], ["zoom"], 5, a, 12, b] as never;
  const round = { "line-cap": "round", "line-join": "round" } as const;

  map.addSource(SRC_PLANNED, { type: "geojson", data: plannedData() });
  map.addSource("bbr-gaps", { type: "geojson", data: gapData() });
  map.addSource(SRC_DONE, { type: "geojson", data: doneData(progressKm) });
  map.addSource(SRC_TOWNS, { type: "geojson", data: townData(progressKm) });
  map.addSource(SRC_FOCUS, { type: "geojson", data: focusData(null) });

  map.addLayer(
    {
      id: "bbr-gaps",
      type: "line",
      source: "bbr-gaps",
      layout: round,
      paint: { "line-color": C.ink, "line-opacity": 0.45, "line-width": 1.5, "line-dasharray": [0.1, 2.5] },
    },
    beforeId,
  );
  map.addLayer(
    {
      id: "bbr-planned",
      type: "line",
      source: SRC_PLANNED,
      layout: { "line-join": "round" },
      paint: { "line-color": C.ink, "line-opacity": 0.6, "line-width": width(1.6, 2.4), "line-dasharray": [1.8, 1.5] },
    },
    beforeId,
  );
  // The selected day: a white glow under the line, so the stage stands out from the rest of the route.
  map.addLayer(
    {
      id: "bbr-focus-glow",
      type: "line",
      source: SRC_FOCUS,
      layout: round,
      paint: { "line-color": "#ffffff", "line-opacity": 0.28, "line-width": width(10, 20), "line-blur": 7 },
    },
    beforeId,
  );
  map.addLayer(
    {
      id: "bbr-focus",
      type: "line",
      source: SRC_FOCUS,
      layout: round,
      paint: { "line-color": "#ffffff", "line-opacity": 0.9, "line-width": width(2.4, 3.6) },
    },
    beforeId,
  );
  map.addLayer(
    {
      id: "bbr-done-glow",
      type: "line",
      source: SRC_DONE,
      layout: round,
      paint: { "line-color": C.accent, "line-opacity": 0.55, "line-width": width(12, 22), "line-blur": 9 },
    },
    beforeId,
  );
  map.addLayer(
    {
      id: "bbr-done-casing",
      type: "line",
      source: SRC_DONE,
      layout: round,
      paint: { "line-color": C.dark, "line-width": width(5.5, 9) },
    },
    beforeId,
  );
  map.addLayer(
    {
      id: "bbr-done",
      type: "line",
      source: SRC_DONE,
      layout: round,
      paint: { "line-color": C.accentLight, "line-width": width(3.4, 6) },
    },
    beforeId,
  );

  const isEnd = ["in", ["get", "kind"], ["literal", ["start", "finish"]]] as never;
  const done = ["get", "done"] as never;
  map.addLayer({
    id: "bbr-town-ring",
    type: "circle",
    source: SRC_TOWNS,
    filter: ["==", ["get", "day"], -1],
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 4.5, 8, 7, 15, 12, 19],
      "circle-color": C.accentLight,
      "circle-opacity": 0.28,
      "circle-stroke-color": C.accent,
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "bbr-towns",
    type: "circle",
    source: SRC_TOWNS,
    filter: ["!", isEnd],
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 4.5, 2.6, 5.6, 5.5, 7, 9, 12, 12],
      "circle-color": ["case", done, C.accent, C.dark],
      "circle-stroke-color": C.ink,
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 4.5, 1, 7, 1.8],
    },
  });
  map.addLayer({
    id: "bbr-ends",
    type: "circle",
    source: SRC_TOWNS,
    filter: isEnd,
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 4.5, 5.5, 7, 10, 12, 13],
      "circle-color": ["case", ["==", ["get", "kind"], "finish"], ["case", done, C.accent, C.dark], C.dark],
      "circle-stroke-color": C.ink,
      "circle-stroke-width": 2.5,
    },
  });
  map.addLayer({
    id: "bbr-town-num",
    type: "symbol",
    source: SRC_TOWNS,
    minzoom: 5.4,
    filter: ["!", isEnd],
    layout: {
      "text-field": ["to-string", ["get", "day"]],
      "text-font": ["Noto Sans Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 5.4, 7.5, 7, 11, 12, 13],
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: { "text-color": C.ink },
  });
  map.addLayer({
    id: "bbr-end-label",
    type: "symbol",
    source: SRC_TOWNS,
    filter: isEnd,
    layout: {
      "text-field": [
        "concat",
        ["case", ["==", ["get", "kind"], "start"], "START", "FINISH"],
        "\n",
        ["get", "name"],
      ],
      "text-font": ["Noto Sans Bold"],
      "text-size": 11.5,
      "text-letter-spacing": 0.14,
      "text-line-height": 1.25,
      "text-anchor": "left",
      // The finish label drops below its marker, clear of the base map's own "Wellington".
      "text-offset": ["case", ["==", ["get", "kind"], "finish"], ["literal", [1.2, 1.3]], ["literal", [1.3, 0]]],
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: { "text-color": C.ink, "text-halo-color": C.halo, "text-halo-width": 2 },
  });
}

const HANDLERS = [
  "scrollZoom",
  "boxZoom",
  "dragRotate",
  "dragPan",
  "keyboard",
  "doubleClickZoom",
  "touchZoomRotate",
  "touchPitch",
] as const;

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

    loadMapStyle(controller.signal)
      .then((style) => {
        if (controller.signal.aborted) return;
        map = new MapLibreMap({
          container: el,
          style,
          bounds: BOUNDS,
          fitBoundsOptions: { padding: 40 },
          maxBounds: NZ_BOUNDS,
          minZoom: 3.5,
          maxZoom: 15.5,
          maxPitch: 70,
          attributionControl: false, // credited in our own markup beside the map
          dragRotate: true,
          pitchWithRotate: true,
        });
        mapRef.current = map;
        // Tile hiccups are routine; the map keeps what it has. Nothing to surface.
        map.on("error", () => {});

        map.on("load", () => {
          if (!map) return;
          addRouteLayers(map, latest.current.progressKm);
          setReady(true);
          latest.current.onReady();
        });

        map.on("click", (e) => {
          if (!map || !latest.current.interactive) return;
          const { x, y } = e.point;
          // Generous hit area: the markers are small and fingers are not.
          const hits = map.queryRenderedFeatures(
            [
              [x - 16, y - 16],
              [x + 16, y + 16],
            ],
            { layers: ["bbr-towns", "bbr-ends"] },
          );
          if (!hits.length) {
            latest.current.onSelectDay(null);
            return;
          }
          const nearest = hits
            .map((f) => {
              const p = map!.project((f.geometry as unknown as { coordinates: LngLat }).coordinates);
              return { day: Number(f.properties.day), d: (p.x - x) ** 2 + (p.y - y) ** 2 };
            })
            .sort((a, b) => a.d - b.d)[0];
          latest.current.onSelectDay(Math.max(1, nearest.day)); // the start marker opens day 1
        });

        const pointer = (on: boolean) => () => {
          if (map) map.getCanvas().style.cursor = on && latest.current.interactive ? "pointer" : "";
        };
        for (const layer of ["bbr-towns", "bbr-ends"]) {
          map.on("mouseenter", layer, pointer(true));
          map.on("mouseleave", layer, pointer(false));
        }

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
      samRef.current = scrubRef.current = null;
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
    (map.getSource(SRC_FOCUS) as GeoJSONSource | undefined)?.setData(focusData(interactive ? selectedDay : null));
  }, [selectedDay, interactive, ready]);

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
  /** True while the camera is framing the selected day (until a view button or a new pick says otherwise) */
  const dayFocus = useRef(false);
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
    if (dayChanged) dayFocus.current = day != null;

    const stage = day == null ? undefined : stageByDay(day);
    // A new pick always flies there, even after panning; after that, re-frame (sheet opening,
    // 2D/3D toggle) only until the visitor moves the map themselves.
    if (stage && dayFocus.current && (dayChanged || view !== "free" || moved || toggled3d)) {
      const [top, right, bottom, left] = padKey.split(",").map(Number);
      map.resize();
      map.setPadding({ top, right, bottom, left });
      const bearing = threeD ? sideOnBearing(stage) : 0;
      const pitch = threeD ? DAY_PITCH : 0;
      const fit = map.cameraForBounds(stageBounds(stage), { padding: 36, bearing });
      if (!fit) return;
      // Tilting pushes the far end of the stage back; pull out a touch so it stays in frame.
      const zoom = Math.min(13.5, (fit.zoom ?? 10) - (threeD ? 0.45 : 0));
      const camera = { center: fit.center, zoom, bearing, pitch };
      if (!animate) map.jumpTo(camera);
      else if (dayChanged) map.flyTo({ ...camera, duration: 2400, curve: 1.3, essential: false });
      else map.easeTo({ ...camera, duration });
      return;
    }

    if (view === "free" && !moved) {
      // The visitor is exploring: leave the camera alone. Only the 2D / 3D toggle changes the tilt.
      if (toggled3d) map.easeTo({ pitch: threeD ? 55 : 0, bearing: threeD ? map.getBearing() : 0, duration });
      return;
    }

    const [top, right, bottom, left] = padKey.split(",").map(Number);
    map.resize();
    map.setPadding({ top, right, bottom, left });

    if (view === "follow" && followKm != null) {
      map.easeTo({
        center: pointAtKm(followKm + 2), // a little ahead of him, so the road to come is in view
        zoom: interactive ? 11.2 : 9.6,
        pitch: threeD ? (interactive ? 56 : 42) : 0,
        // North stays up: the route runs south the whole way, and an upside-down country is hard to read.
        bearing: 0,
        duration,
      });
    } else {
      map.fitBounds(BOUNDS, { padding: 24, pitch: 0, bearing: 0, duration, linear: true });
    }
  }, [ready, host, view, viewNonce, threeD, padKey, followKm, interactive, reducedMotion, selectedDay]);

  return null;
}
