/**
 * Base map: OpenFreeMap "positron" vector tiles, recoloured at runtime to the campaign palette
 * (warm off-white land, muted water, quiet roads and labels) so the route line is the hero.
 * Terrain and hillshade come from the AWS Terrain Tiles (terrarium encoding). No API keys.
 */
import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const TERRAIN_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

export const TERRAIN_SOURCE = "bbr-dem";
const HILLSHADE_SOURCE = "bbr-dem-hillshade";
export const TERRAIN_EXAGGERATION = 1.45;

export const MAP_COLOURS = {
  land: "#f4efe8",
  water: "#c3d2d6",
  waterLine: "#b4c6cb",
  park: "#e4e6d4",
  wood: "#dde2cc",
  urban: "#ece5db",
  road: "#e3d9cc",
  roadMajor: "#fcfaf6",
  roadCasing: "#d9cdbf",
  boundary: "#cfc3b6",
  label: "#5f5650",
  labelStrong: "#1f2a33",
  labelWater: "#6f8a92",
  halo: "#f7f3ee",
  ink: "#1a242c",
  accent: "#c75a2c",
  accentLight: "#e0733e",
} as const;

const C = MAP_COLOURS;

/** Layers that add clutter around a running route. */
const DROP = /^(building|aeroway|railway|road_area_pier|road_pier|highway-shield|road_shield|airport|highway-name|label_country|label_state|boundary_disputed|landcover_ice|landcover_glacier)/;

type AnyLayer = LayerSpecification & { paint?: Record<string, unknown>; layout?: Record<string, unknown> };

function recolour(layer: AnyLayer): AnyLayer {
  const paint: Record<string, unknown> = { ...layer.paint };
  const id = layer.id;

  if (layer.type === "background") paint["background-color"] = C.land;
  else if (layer.type === "fill") {
    if (id === "water") paint["fill-color"] = C.water;
    else if (id === "park") paint["fill-color"] = C.park;
    else if (id.startsWith("landcover_wood")) paint["fill-color"] = C.wood;
    else if (id.startsWith("landuse")) paint["fill-color"] = C.urban;
  } else if (layer.type === "line") {
    if (id === "waterway") paint["line-color"] = C.waterLine;
    else if (id.startsWith("boundary")) paint["line-color"] = C.boundary;
    else if (id.includes("casing")) paint["line-color"] = C.roadCasing;
    else if (id.includes("inner")) paint["line-color"] = C.roadMajor;
    else paint["line-color"] = C.road;
  } else if (layer.type === "symbol") {
    const water = id.startsWith("water");
    paint["text-color"] = water ? C.labelWater : id.startsWith("label_city") ? C.labelStrong : C.label;
    paint["text-halo-color"] = water ? "rgba(195, 210, 214, 0.6)" : C.halo;
    paint["text-halo-width"] = 1.4;
    paint["text-halo-blur"] = 0.5;
  }
  return { ...layer, paint } as AnyLayer;
}

function withTerrain(style: StyleSpecification): StyleSpecification {
  const dem = {
    type: "raster-dem" as const,
    tiles: [TERRAIN_TILES],
    encoding: "terrarium" as const,
    tileSize: 256,
    maxzoom: 12,
  };

  const layers = [...style.layers];
  // Hillshade sits over land and water fills but under roads and labels.
  const firstLine = layers.findIndex((l) => l.type === "line" || l.type === "symbol");
  const hillshade: LayerSpecification = {
    id: "bbr-hillshade",
    type: "hillshade",
    source: HILLSHADE_SOURCE,
    paint: {
      "hillshade-exaggeration": 0.32,
      "hillshade-shadow-color": "#6b5d52",
      "hillshade-highlight-color": "#ffffff",
      "hillshade-accent-color": "#8a7e77",
    },
  };
  const extra: LayerSpecification[] = [hillshade];
  // The elevation tiles include the sea floor. Repeat the water fill on top so the sea stays flat.
  const water = layers.find((l) => l.id === "water");
  if (water) extra.push({ ...water, id: "bbr-water-top" } as LayerSpecification);
  layers.splice(firstLine < 0 ? layers.length : firstLine, 0, ...extra);

  return {
    ...style,
    // Separate sources for terrain and hillshade: sharing one causes visible seams.
    sources: { ...style.sources, [TERRAIN_SOURCE]: dem, [HILLSHADE_SOURCE]: dem },
    layers,
  };
}

/** If the style can't be fetched: plain land colour. The route and markers still draw on top. */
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
