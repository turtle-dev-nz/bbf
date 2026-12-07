/**
 * Base map: "dark topo". OpenFreeMap "positron" vector tiles stripped back and recoloured at runtime
 * to a near-black base, with the land drawn as white contour lines and the coast picked out in
 * orange, like a broadcast stage map. The route stays the brightest thing on screen.
 *
 * Contours are built in the browser by maplibre-contour from the same AWS Terrain Tiles
 * (terrarium encoding) that drive the 3D terrain and hillshade. No API keys.
 *
 * The South Island isn't part of the run, so it sits under a dark veil: still there, so the
 * country reads right, but out of the way.
 */
import { addProtocol, type LayerSpecification, type StyleSpecification } from "maplibre-gl";
import mlcontour from "maplibre-contour";

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const TERRAIN_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const DEM_MAXZOOM = 12;

export const TERRAIN_SOURCE = "bbr-dem";
const HILLSHADE_SOURCE = "bbr-dem-hillshade";
const CONTOUR_SOURCE = "bbr-contours";
const MASK_SOURCE = "bbr-mask";
/** Hills pushed up so the climbs read: gently for the whole route, harder when zoomed to one day. */
export const TERRAIN_EXAGGERATION = 1.6;
export const TERRAIN_EXAGGERATION_DAY = 2.4;

export const MAP_COLOURS = {
  land: "#11161a",
  water: "#07090b",
  lake: "#0a0d10",
  coast: "#e0733e",
  contour: "#ffffff",
  road: "#3a4248",
  roadMajor: "#525b62",
  boundary: "#2a3136",
  label: "#8b949a",
  labelStrong: "#e9edef",
  labelWater: "#4f5a61",
  halo: "#0b0f12",
  veil: "#090c0e",
  /** Planned route, start/finish markers and their labels: white on the dark base */
  ink: "#f3f5f6",
  /** Fill for towns not reached yet */
  dark: "#11161a",
  accent: "#ff6a2b",
  accentLight: "#ff8a4c",
} as const;

const C = MAP_COLOURS;

/** Contour spacing by zoom, in metres: [minor, major]. Majors are drawn brighter and thicker. */
const CONTOUR_THRESHOLDS: Record<number, [number, number]> = {
  5: [200, 1000],
  7: [100, 500],
  9: [50, 250],
  11: [20, 100],
  13: [10, 50],
};

/**
 * Covers everything south-west of a line drawn through Cook Strait: the South Island, Stewart
 * Island and the Chathams. Threaded between Cape Jackson / Perano Head and Cape Terawhiti so
 * Wellington and the Kāpiti coast stay clear.
 */
const SOUTH_VEIL: [number, number][] = [
  [158, -40.2],
  [173.4, -40.4],
  [174.45, -40.95],
  [174.48, -41.25],
  [174.55, -41.5],
  [175.3, -41.8],
  [176.5, -42.1],
  [188, -42.1],
  [188, -52],
  [158, -52],
  [158, -40.2],
];

/** Layers that add clutter around a running route, or have no place in a line-drawn map. */
const DROP =
  /^(building|aeroway|railway|road_area_pier|road_pier|highway_path|highway_minor|highway-shield|road_shield|airport|highway-name|label_country|label_state|label_other|boundary_disputed|boundary_3|landcover|landuse|park|tunnel)/;

type AnyLayer = LayerSpecification & {
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
  source?: string;
  "source-layer"?: string;
};

function recolour(layer: AnyLayer): AnyLayer {
  const paint: Record<string, unknown> = { ...layer.paint };
  const layout: Record<string, unknown> = { ...layer.layout };
  const id = layer.id;

  if (layer.type === "background") paint["background-color"] = C.land;
  else if (layer.type === "fill") {
    if (id === "water") paint["fill-color"] = ["match", ["get", "class"], "ocean", C.water, C.lake];
  } else if (layer.type === "line") {
    if (id === "waterway") {
      paint["line-color"] = C.labelWater;
      paint["line-opacity"] = 0.35;
    } else if (id.startsWith("boundary")) paint["line-color"] = C.boundary;
    else if (id.includes("casing")) paint["line-opacity"] = 0;
    else if (id.includes("motorway") || id.includes("inner")) paint["line-color"] = C.roadMajor;
    else paint["line-color"] = C.road;
    if (id.startsWith("highway")) {
      // Roads are context, not the story: thin and dim, fading out as you zoom out.
      paint["line-opacity"] = id.includes("casing") ? 0 : ["interpolate", ["linear"], ["zoom"], 5, 0.25, 10, 0.55];
      paint["line-width"] = ["interpolate", ["linear"], ["zoom"], 5, 0.5, 10, 1, 14, 2.2];
    }
  } else if (layer.type === "symbol") {
    const water = id.startsWith("water");
    const city = id.startsWith("label_city");
    paint["text-color"] = water ? C.labelWater : city ? C.labelStrong : C.label;
    paint["text-halo-color"] = C.halo;
    paint["text-halo-width"] = 1.4;
    paint["text-halo-blur"] = 0.4;
    if (id.startsWith("label_")) {
      // The base style's black town dots vanish on a dark map, so labels stand alone, set as
      // tracked-out capitals in the manner of a sports graphic.
      delete layout["icon-image"];
      layout["text-anchor"] = "center";
      layout["text-offset"] = [0, 0];
      layout["text-transform"] = "uppercase";
      layout["text-letter-spacing"] = 0.12;
      layout["text-font"] = city ? ["Noto Sans Bold"] : ["Noto Sans Regular"];
    }
  }
  return { ...layer, paint, layout } as AnyLayer;
}

/* ── Contours: one DemSource per page, registered with MapLibre once ── */
let contourUrl: string | null = null;
function contourTilesUrl(): string {
  if (contourUrl) return contourUrl;
  const dem = new mlcontour.DemSource({
    url: TERRAIN_TILES,
    encoding: "terrarium",
    maxzoom: DEM_MAXZOOM,
    worker: true, // contour tracing happens off the main thread
  });
  dem.setupMaplibre({ addProtocol: addProtocol as never });
  contourUrl = dem.contourProtocolUrl({
    thresholds: CONTOUR_THRESHOLDS,
    contourLayer: "contours",
    elevationKey: "ele",
    levelKey: "level",
    extent: 4096,
    buffer: 1,
  });
  return contourUrl;
}

function contourLayers(): LayerSpecification[] {
  // Terrarium tiles include the sea floor; contours only on land.
  const onLand = [">", ["get", "ele"], 0] as never;
  return [
    {
      id: "bbr-contour-minor",
      type: "line",
      source: CONTOUR_SOURCE,
      "source-layer": "contours",
      filter: ["all", onLand, ["==", ["get", "level"], 0]] as never,
      layout: { "line-join": "round" },
      paint: {
        "line-color": C.contour,
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0.07, 10, 0.13, 13, 0.18],
        "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.4, 12, 0.7],
      },
    },
    {
      id: "bbr-contour-major",
      type: "line",
      source: CONTOUR_SOURCE,
      "source-layer": "contours",
      filter: ["all", onLand, [">", ["get", "level"], 0]] as never,
      layout: { "line-join": "round" },
      paint: {
        "line-color": C.contour,
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.22, 10, 0.34, 13, 0.42],
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 12, 1.2],
      },
    },
  ];
}

function contourLabels(): LayerSpecification {
  return {
    id: "bbr-contour-label",
    type: "symbol",
    source: CONTOUR_SOURCE,
    "source-layer": "contours",
    minzoom: 11.5,
    filter: ["all", [">", ["get", "ele"], 0], [">", ["get", "level"], 0]] as never,
    layout: {
      "symbol-placement": "line",
      "text-field": ["concat", ["number-format", ["get", "ele"], {}], " m"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 9.5,
      "text-letter-spacing": 0.06,
    },
    paint: { "text-color": "rgba(255,255,255,0.45)", "text-halo-color": C.land, "text-halo-width": 1.2 },
  };
}

/** Orange coastline, drawn from the base map's own water polygons (oceans bold, lakes faint). */
function coastLayers(water: AnyLayer | undefined): LayerSpecification[] {
  if (!water?.source || !water["source-layer"]) return [];
  const base = { type: "line" as const, source: water.source, "source-layer": water["source-layer"] };
  const ocean = ["==", ["get", "class"], "ocean"] as never;
  return [
    {
      ...base,
      id: "bbr-coast-glow",
      filter: ocean,
      layout: { "line-join": "round" },
      paint: {
        "line-color": C.coast,
        "line-opacity": 0.22,
        "line-width": ["interpolate", ["linear"], ["zoom"], 4, 3, 10, 6],
        "line-blur": 3,
      },
    },
    {
      ...base,
      id: "bbr-coast",
      filter: ocean,
      layout: { "line-join": "round" },
      paint: {
        "line-color": C.coast,
        "line-opacity": 0.85,
        "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.8, 10, 1.4, 14, 2],
      },
    },
    {
      ...base,
      id: "bbr-lakeshore",
      filter: ["!", ocean] as never,
      minzoom: 7,
      paint: { "line-color": C.coast, "line-opacity": 0.4, "line-width": 0.7 },
    },
  ] as LayerSpecification[];
}

function withTerrain(style: StyleSpecification): StyleSpecification {
  const dem = {
    type: "raster-dem" as const,
    tiles: [TERRAIN_TILES],
    encoding: "terrarium" as const,
    tileSize: 256,
    maxzoom: DEM_MAXZOOM,
  };

  const layers = [...style.layers] as AnyLayer[];
  const water = layers.find((l) => l.id === "water");
  // Hillshade, contours, the sea on top (so the sea floor stays flat and contour-free), then the
  // coast: all over the background but under roads and labels.
  const firstLine = layers.findIndex((l) => l.type === "line" || l.type === "symbol");
  const hillshade: LayerSpecification = {
    id: "bbr-hillshade",
    type: "hillshade",
    source: HILLSHADE_SOURCE,
    paint: {
      "hillshade-exaggeration": 0.28,
      "hillshade-shadow-color": "#000000",
      "hillshade-highlight-color": "#2b343a",
      "hillshade-accent-color": "#050708",
    },
  };
  const under: LayerSpecification[] = [hillshade, ...contourLayers()];
  if (water) under.push({ ...water, id: "bbr-water-top" } as LayerSpecification);
  under.push(...coastLayers(water));
  layers.splice(firstLine < 0 ? layers.length : firstLine, 0, ...(under as AnyLayer[]));

  // Contour labels sit under the place names; the veil goes over everything in the base map.
  const firstLabel = layers.findIndex((l) => l.type === "symbol" && l.id.startsWith("label_"));
  layers.splice(firstLabel < 0 ? layers.length : firstLabel, 0, contourLabels() as AnyLayer);
  layers.push({
    id: "bbr-south-veil",
    type: "fill",
    source: MASK_SOURCE,
    paint: { "fill-color": C.veil, "fill-opacity": 0.78 },
  } as AnyLayer);

  return {
    ...style,
    sources: {
      ...style.sources,
      // Separate sources for terrain and hillshade: sharing one causes visible seams.
      [TERRAIN_SOURCE]: dem,
      [HILLSHADE_SOURCE]: dem,
      [CONTOUR_SOURCE]: { type: "vector", tiles: [contourTilesUrl()], maxzoom: 14 },
      [MASK_SOURCE]: {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [SOUTH_VEIL] } },
      },
    },
    layers: layers as LayerSpecification[],
  };
}

/** If the style can't be fetched: plain dark base. Contours, the route and markers still draw on top. */
function fallbackStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    sources: {},
    layers: [{ id: "background", type: "background", paint: { "background-color": C.land } }],
  };
}

export async function loadMapStyle(signal?: AbortSignal): Promise<StyleSpecification> {
  let style: StyleSpecification;
  try {
    const res = await fetch(STYLE_URL, { signal });
    if (!res.ok) throw new Error(String(res.status));
    const base = (await res.json()) as StyleSpecification;
    const layers = (base.layers as AnyLayer[]).filter((l) => !DROP.test(l.id)).map(recolour);
    const sources = { ...base.sources };
    for (const key of Object.keys(sources)) {
      if (!layers.some((l) => "source" in l && l.source === key)) delete sources[key];
    }
    style = { ...base, sources, layers: layers as LayerSpecification[] };
  } catch (e) {
    if (signal?.aborted) throw e;
    style = fallbackStyle();
  }
  return withTerrain(style);
}
