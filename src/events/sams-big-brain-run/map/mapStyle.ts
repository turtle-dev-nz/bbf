/**
 * Base map: "light outdoor". A small style of our own, drawn straight from OpenFreeMap's
 * OpenMapTiles vector tiles: flat blocks of colour (off-white land, green bush, soft blue water),
 * white roads with no casings, strong hill shading and faint contours. Detail is kept low on
 * purpose: no buildings, no points of interest, minor roads and tracks only once zoomed in.
 * Tracks and bush are there so it shows when Sam leaves the road.
 *
 * Hillshade, 3D terrain and contours (maplibre-contour, built in the browser) all come from the
 * AWS Terrain Tiles (terrarium encoding; LINZ 8 m DEM for New Zealand). No API keys.
 *
 * Everything outside New Zealand is covered in flat sea, and the South Island (not part of the
 * run) sits under a pale veil: still there so the country reads right, but out of the way.
 */
import { addProtocol, type LayerSpecification, type StyleSpecification } from "maplibre-gl";
import mlcontour from "maplibre-contour";

const TILES_URL = "https://tiles.openfreemap.org/planet";
const GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const TERRAIN_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
/** z13 is about 10 m a pixel in New Zealand, close to the 8 m LINZ source: sharp hills close up. */
const DEM_MAXZOOM = 13;

const OMT = "openmaptiles";
export const TERRAIN_SOURCE = "bbr-dem";
const HILLSHADE_SOURCE = "bbr-dem-hillshade";
const CONTOUR_SOURCE = "bbr-contours";
const VEIL_SOURCE = "bbr-veil";
const MASK_SOURCE = "bbr-mask";
/** Hills pushed up so the climbs read: firmly for the whole route, harder when zoomed to one day. */
export const TERRAIN_EXAGGERATION = 2.5;
export const TERRAIN_EXAGGERATION_DAY = 2.5;

export const MAP_COLOURS = {
  land: "#eeece6",
  town: "#e3e1db",
  park: "#dce8d0",
  bush: "#c4dbb5",
  water: "#bcd5e2",
  river: "#9fc2d4",
  road: "#ffffff",
  track: "#7f7360",
  contour: "#5e5a50",
  label: "#5a6168",
  labelStrong: "#262e35",
  labelWater: "#5b7f93",
  labelPeak: "#6e604b",
  halo: "#ffffff",
  veil: "#f4f3ef",
  /** Unfocused route: still to run, and the other days when one is picked */
  navy: "#1f3a5f",
  /** Run so far, the picked day, Sam */
  accent: "#f2601f",
  accentLight: "#ff8a4c",
  white: "#ffffff",
} as const;

const C = MAP_COLOURS;

/**
 * Contour spacing by zoom, in metres: [minor, major]. Majors are drawn darker and thicker.
 * None below z9: at country scale they were near invisible but still traced for the whole map.
 * 20 m is the closest spacing; 10 m doubled the tracing close up for little visible gain.
 */
const CONTOUR_MINZOOM = 9;
const CONTOUR_THRESHOLDS: Record<number, [number, number]> = {
  9: [50, 250],
  11: [20, 100],
};

/**
 * Covers everything south-west of a line drawn through Cook Strait: the South Island and Stewart
 * Island. Threaded between Cape Jackson / Perano Head and Cape Terawhiti so Wellington and the
 * Kāpiti coast stay clear.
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

/**
 * A loose ring around mainland New Zealand and Stewart Island, always out at sea. Everything
 * outside it is painted over in the sea colour, so no other land or labels ever show.
 */
const NZ_RING: [number, number][] = [
  [165, -47.8],
  [166, -44.8],
  [171.5, -40],
  [171.5, -33.8],
  [174.5, -33.8],
  [179.2, -37],
  [179.2, -41.5],
  [175.5, -42.6],
  [171.5, -48],
  [165, -47.8],
];
const WORLD: [number, number][] = [
  [-180, -85],
  [180, -85],
  [180, 85],
  [-180, 85],
  [-180, -85],
];

const zoomed = (...stops: unknown[]) => ["interpolate", ["linear"], ["zoom"], ...stops] as never;
/** True for features in the veiled south: their roads and labels are left off. */
const notSouth = ["!", ["within", { type: "Polygon", coordinates: [SOUTH_VEIL] }]] as never;
const cls = (...classes: string[]) => ["match", ["get", "class"], classes, true, false] as never;
const notTunnel = ["!=", ["get", "brunnel"], "tunnel"] as never;

/*
 * ── Elevation: one DemSource per page, registered with MapLibre once ──
 * Terrain, hillshade and contours all read their tiles through it, so each elevation tile is
 * downloaded and decoded once (it used to be three times: once per source).
 */
let demUrls: { dem: string; contours: string } | null = null;
function elevationUrls(): { dem: string; contours: string } {
  if (demUrls) return demUrls;
  const dem = new mlcontour.DemSource({
    url: TERRAIN_TILES,
    encoding: "terrarium",
    maxzoom: DEM_MAXZOOM,
    cacheSize: 200, // room for terrain, hillshade and contours to share a full screen of tiles
    worker: true, // decoding and contour tracing happen off the main thread
  });
  dem.setupMaplibre({ addProtocol: addProtocol as never });
  const contours = dem.contourProtocolUrl({
    thresholds: CONTOUR_THRESHOLDS,
    contourLayer: "contours",
    elevationKey: "ele",
    levelKey: "level",
    extent: 4096,
    buffer: 1,
  });
  demUrls = { dem: dem.sharedDemProtocolUrl, contours };
  return demUrls;
}

/** Land, bush and towns: flat fills, no outlines. */
function groundLayers(): LayerSpecification[] {
  return [
    { id: "background", type: "background", paint: { "background-color": C.land } },
    {
      id: "town",
      type: "fill",
      source: OMT,
      "source-layer": "landuse",
      minzoom: 8,
      filter: cls("residential", "suburb", "neighbourhood", "commercial", "industrial", "retail"),
      paint: { "fill-color": C.town, "fill-opacity": zoomed(8, 0, 9, 1) },
    },
    {
      id: "park",
      type: "fill",
      source: OMT,
      "source-layer": "park",
      paint: { "fill-color": C.park },
    },
    {
      id: "bush",
      type: "fill",
      source: OMT,
      "source-layer": "landcover",
      filter: cls("wood"),
      paint: { "fill-color": C.bush, "fill-antialias": false },
    },
  ];
}

function hillshadeLayer(): LayerSpecification {
  return {
    id: "bbr-hillshade",
    type: "hillshade",
    source: HILLSHADE_SOURCE,
    paint: {
      "hillshade-exaggeration": 0.6,
      "hillshade-shadow-color": "rgba(38, 50, 36, 0.62)",
      "hillshade-highlight-color": "rgba(255, 255, 255, 0.55)",
      "hillshade-accent-color": "rgba(60, 66, 52, 0.4)",
    },
  };
}

function contourLayers(): LayerSpecification[] {
  // Terrarium tiles include the sea floor; contours only on land.
  const onLand = [">", ["get", "ele"], 0] as never;
  const base = { type: "line" as const, source: CONTOUR_SOURCE, "source-layer": "contours" };
  return [
    {
      ...base,
      id: "bbr-contour-minor",
      minzoom: CONTOUR_MINZOOM,
      filter: ["all", onLand, ["==", ["get", "level"], 0]] as never,
      layout: { "line-join": "round" },
      paint: {
        "line-color": C.contour,
        "line-opacity": zoomed(9, 0.06, 11, 0.12, 13, 0.16),
        "line-width": zoomed(9, 0.4, 13, 0.7),
      },
    },
    {
      ...base,
      id: "bbr-contour-major",
      minzoom: CONTOUR_MINZOOM,
      filter: ["all", onLand, [">", ["get", "level"], 0]] as never,
      layout: { "line-join": "round" },
      paint: {
        "line-color": C.contour,
        "line-opacity": zoomed(9, 0.15, 11, 0.22, 13, 0.3),
        "line-width": zoomed(9, 0.6, 12, 1),
      },
    },
  ];
}

/** The sea goes on top of the hillshade and contours, so the sea floor stays flat and blank. */
function waterLayers(): LayerSpecification[] {
  return [
    {
      id: "water",
      type: "fill",
      source: OMT,
      "source-layer": "water",
      filter: notTunnel,
      paint: { "fill-color": C.water },
    },
    {
      id: "river",
      type: "line",
      source: OMT,
      "source-layer": "waterway",
      minzoom: 8,
      filter: ["all", notTunnel, cls("river", "stream", "canal")] as never,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": C.river,
        // Rivers from z8; streams fade in from z10, thinner.
        "line-width": zoomed(8, ["match", ["get", "class"], "river", 0.8, 0.3], 14, ["match", ["get", "class"], "river", 2.5, 1]),
        "line-opacity": zoomed(10, ["match", ["get", "class"], "river", 1, 0], 12, ["match", ["get", "class"], "river", 1, 0.8]),
      },
    },
  ];
}

/**
 * Tracks and paths (dashed, once zoomed in), then roads: white, no casings, widening with the
 * zoom. Minor streets wait until z12 so towns don't turn to a mesh of lines.
 */
function wayLayers(): LayerSpecification[] {
  const way = { type: "line" as const, source: OMT, "source-layer": "transportation" };
  const round = { "line-join": "round", "line-cap": "round" } as const;
  return [
    {
      ...way,
      id: "track",
      minzoom: 11,
      filter: ["all", notTunnel, notSouth, cls("path", "track")] as never,
      layout: { "line-join": "round" },
      paint: {
        "line-color": C.track,
        "line-opacity": zoomed(11, 0, 12, 0.6, 15, 0.75),
        "line-width": zoomed(11, 0.6, 15, 1.4),
        "line-dasharray": [2.5, 1.5],
      },
    },
    {
      ...way,
      id: "road-minor",
      minzoom: 12,
      filter: ["all", notTunnel, notSouth, cls("minor", "service")] as never,
      layout: round,
      paint: { "line-color": C.road, "line-width": zoomed(12, 0.8, 16, 4) },
    },
    {
      ...way,
      id: "road-mid",
      minzoom: 8,
      filter: ["all", notTunnel, notSouth, cls("secondary", "tertiary")] as never,
      layout: round,
      paint: { "line-color": C.road, "line-width": zoomed(8, 0.5, 12, 1.6, 16, 6) },
    },
    {
      ...way,
      id: "road-major",
      minzoom: 5,
      filter: ["all", notTunnel, notSouth, cls("motorway", "trunk", "primary")] as never,
      layout: round,
      paint: { "line-color": C.road, "line-width": zoomed(5, 0.5, 9, 1.4, 12, 2.6, 16, 8) },
    },
  ];
}

const halo = { "text-halo-color": C.halo, "text-halo-width": 1.5, "text-halo-blur": 0.3 };

function peakLayer(id: string, minzoom: number, height: unknown): LayerSpecification {
  return {
    id,
    type: "symbol",
    source: OMT,
    "source-layer": "mountain_peak",
    minzoom,
    filter: ["all", notSouth, ["has", "name"], cls("peak", "volcano"), height] as never,
    layout: {
      "text-field": [
        "case",
        ["has", "ele"],
        ["concat", ["get", "name"], "\n", ["number-format", ["get", "ele"], {}], " m"],
        ["get", "name"],
      ],
      "text-font": ["Noto Sans Italic"],
      "text-size": 10.5,
      "text-line-height": 1.15,
      "symbol-sort-key": ["-", 0, ["coalesce", ["get", "ele"], 0]],
    },
    paint: { "text-color": C.labelPeak, ...halo },
  };
}

function labelLayers(): LayerSpecification[] {
  const place = (id: string, classes: string[], minzoom: number, font: string, size: never, color: string) =>
    ({
      id,
      type: "symbol",
      source: OMT,
      "source-layer": "place",
      minzoom,
      filter: ["all", notSouth, cls(...classes)] as never,
      layout: {
        "text-field": ["coalesce", ["get", "name:latin"], ["get", "name"]],
        "text-font": [font],
        "text-size": size,
        "text-transform": "uppercase",
        "text-letter-spacing": 0.1,
        "text-max-width": 8,
        "symbol-sort-key": ["get", "rank"],
        // Centred on the place, but stepping aside when a day marker sits on top of it.
        "text-variable-anchor": ["center", "top", "bottom", "left", "right"],
        "text-radial-offset": 1.1,
      },
      paint: { "text-color": color, ...halo },
    }) as LayerSpecification;

  return [
    {
      id: "label_contour",
      type: "symbol",
      source: CONTOUR_SOURCE,
      "source-layer": "contours",
      minzoom: 12,
      filter: ["all", notSouth, [">", ["get", "ele"], 0], [">", ["get", "level"], 0]] as never,
      layout: {
        "symbol-placement": "line",
        "text-field": ["concat", ["number-format", ["get", "ele"], {}], " m"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 9.5,
      },
      paint: { "text-color": "rgba(80, 76, 66, 0.6)", "text-halo-color": C.land, "text-halo-width": 1.2 },
    },
    {
      id: "label_water",
      type: "symbol",
      source: OMT,
      "source-layer": "water_name",
      minzoom: 7,
      filter: ["all", notSouth, cls("lake")] as never,
      layout: {
        "text-field": ["coalesce", ["get", "name:latin"], ["get", "name"]],
        "text-font": ["Noto Sans Italic"],
        "text-size": zoomed(7, 10, 12, 13),
      },
      paint: { "text-color": C.labelWater, ...halo },
    },
    // Peaks: the big ones (1000 m and up) from z9, the rest only once zoomed right in.
    peakLayer("label_peak_high", 9, [">=", ["coalesce", ["get", "ele"], 0], 1000]),
    peakLayer("label_peak", 13, ["<", ["coalesce", ["get", "ele"], 0], 1000]),
    place("label_village", ["village"], 10, "Noto Sans Regular", zoomed(10, 10, 14, 12) as never, C.label),
    place("label_town", ["town"], 7, "Noto Sans Regular", zoomed(7, 10, 12, 13) as never, C.label),
    place("label_city", ["city"], 4, "Noto Sans Bold", zoomed(4, 10, 8, 13, 12, 16) as never, C.labelStrong),
  ];
}

function overLayers(): LayerSpecification[] {
  return [{ id: "bbr-world-mask", type: "fill", source: MASK_SOURCE, paint: { "fill-color": C.water } }];
}

const polygon = (...rings: [number, number][][]) => ({
  type: "geojson" as const,
  data: { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: rings } },
});

/**
 * Built locally, so there is nothing to fetch up front: tiles that fail to load just leave
 * gaps, and the route and markers still draw on top. Async to keep the call site unchanged.
 */
export async function loadMapStyle(signal?: AbortSignal): Promise<StyleSpecification> {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const urls = elevationUrls();
  const dem = {
    type: "raster-dem" as const,
    tiles: [urls.dem],
    encoding: "terrarium" as const,
    tileSize: 256,
    maxzoom: DEM_MAXZOOM,
  };
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    sources: {
      [OMT]: { type: "vector", url: TILES_URL },
      // Separate sources for terrain and hillshade (sharing one causes visible seams), but both
      // read through the shared elevation cache, so the tiles themselves are fetched once.
      [TERRAIN_SOURCE]: dem,
      [HILLSHADE_SOURCE]: dem,
      [CONTOUR_SOURCE]: { type: "vector", tiles: [urls.contours], minzoom: CONTOUR_MINZOOM, maxzoom: 14 },
      [VEIL_SOURCE]: polygon(SOUTH_VEIL),
      [MASK_SOURCE]: polygon(WORLD, NZ_RING),
    },
    layers: [
      ...groundLayers(),
      hillshadeLayer(),
      ...contourLayers(),
      // The South Island fades under a veil; the sea goes over it, so only the land pales.
      { id: "bbr-south-veil", type: "fill", source: VEIL_SOURCE, paint: { "fill-color": C.veil, "fill-opacity": 0.75 } },
      ...waterLayers(),
      ...wayLayers(),
      ...labelLayers(),
      ...overLayers(),
    ],
  };
}
