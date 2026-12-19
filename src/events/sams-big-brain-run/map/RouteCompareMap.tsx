import { useEffect, useRef, useState } from "react";
import { Map as MapLibreMap, NavigationControl, Popup, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import proposal from "../data/routeProposal.json";
import { loadMapStyle, MAP_COLOURS as C } from "./mapStyle";
import { BOUNDS, type LngLat } from "./routeGeometry";

setWorkerUrl(workerUrl);

export type CompareView = "both" | "current" | "proposed";

type Props = { view: CompareView; day: number | null };

/** The V3 mapbook route, kept here so the comparison doesn't change with the route the public site shows. */
const CURRENT = proposal.current.map((s) => ({ ...s, lines: s.lines as LngLat[][] }));
const PROPOSED = proposal.stages.map((s) => ({ ...s, lines: s.lines as LngLat[][] }));

const lines = (list: LngLat[][]) => ({
  type: "FeatureCollection" as const,
  features: list.map((coordinates) => ({
    type: "Feature" as const,
    properties: {},
    geometry: { type: "LineString" as const, coordinates },
  })),
});

/** Where each day starts on both routes. `set`: "same" if the stop hasn't moved. */
function stops() {
  const point = (coordinates: LngLat, set: string, day: number, name: string) => ({
    type: "Feature" as const,
    properties: { set, day, name, label: String(day) },
    geometry: { type: "Point" as const, coordinates },
  });
  const features = PROPOSED.flatMap((p, i) => {
    const current = point(CURRENT[i].lines[0][0], p.startMoved ? "current" : "same", p.day, CURRENT[i].from);
    return p.startMoved ? [current, point(p.lines[0][0], "proposed", p.day, p.from)] : [current];
  });
  return { type: "FeatureCollection" as const, features };
}

const shows = (view: CompareView, set: string) => view === "both" || set === "same" || view === set;

export default function RouteCompareMap({ view, day }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let map: MapLibreMap | null = null;
    loadMapStyle(controller.signal)
      .then((style) => {
        if (controller.signal.aborted || !hostRef.current) return;
        map = new MapLibreMap({
          container: hostRef.current,
          style,
          bounds: BOUNDS,
          fitBoundsOptions: { padding: 40 },
          attributionControl: false, // credited under the map
          dragRotate: false,
          touchPitch: false,
        });
        mapRef.current = map;
        map.addControl(new NavigationControl({ showCompass: false }), "top-right");
        map.on("error", () => {});
        map.on("load", () => {
          if (!map) return;
          addLayers(map);
          setReady(true);
        });
        map.on("click", (e) => {
          if (!map) return;
          const { x, y } = e.point;
          const box: [[number, number], [number, number]] = [
            [x - 10, y - 10],
            [x + 10, y + 10],
          ];
          const hit = map.queryRenderedFeatures(box, { layers: ["cmp-stops"] })[0];
          if (!hit) return;
          const { set, day: hitDay, name } = hit.properties as { set: string; day: number; name: string };
          const which = set === "same" ? "Same on both routes" : set === "proposed" ? "Proposed stop" : "Current stop";
          const body = document.createElement("div");
          const title = document.createElement("strong");
          title.textContent = `Day ${hitDay} starts: ${name}`;
          body.append(title, document.createElement("br"), which);
          new Popup({ offset: 14 })
            .setLngLat((hit.geometry as unknown as { coordinates: LngLat }).coordinates)
            .setDOMContent(body)
            .addTo(map);
        });
      })
      .catch(() => {});
    return () => {
      controller.abort();
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const visible = (id: string, on: boolean) => map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    visible("cmp-current", view !== "proposed");
    visible("cmp-proposed", view !== "current");
    visible("cmp-proposed-casing", view !== "current");
    const sets = ["same", "current", "proposed"].filter((s) => shows(view, s));
    const filter = ["in", ["get", "set"], ["literal", sets]] as never;
    map.setFilter("cmp-stops", filter);
    map.setFilter("cmp-numbers", filter);
  }, [view, ready]);

  // The picked day: highlighted on whichever route is shown (proposed when both are), both in frame.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const current = day == null ? [] : CURRENT[day - 1].lines;
    const proposed = day == null ? [] : PROPOSED[day - 1].lines;
    (map.getSource("cmp-day") as GeoJSONSource).setData(lines(view === "current" ? current : proposed));
    const points = [...current, ...proposed].flat();
    const lng = points.map((p) => p[0]);
    const lat = points.map((p) => p[1]);
    map.fitBounds(
      points.length
        ? [
            [Math.min(...lng), Math.min(...lat)],
            [Math.max(...lng), Math.max(...lat)],
          ]
        : BOUNDS,
      { padding: 50, duration: 800 },
    );
  }, [day, view, ready]);

  return <div ref={hostRef} className="bbr-cmp-canvas" role="region" aria-label="Map comparing the current and proposed routes" />;
}

function addLayers(map: MapLibreMap) {
  const source = (id: string, data: unknown) => map.addSource(id, { type: "geojson", data } as never);
  const line = (id: string, src: string, paint: object) =>
    map.addLayer({ id, type: "line", source: src, layout: { "line-join": "round", "line-cap": "round" }, paint } as never);

  source("cmp-current", lines(CURRENT.flatMap((s) => s.lines)));
  source("cmp-proposed", lines(PROPOSED.flatMap((s) => s.lines)));
  source("cmp-only-proposed", lines(proposal.onlyProposed as LngLat[][]));
  source("cmp-day", lines([]));
  source("cmp-stops", stops());

  // Where both follow the same road, the navy line sits inside the orange one.
  line("cmp-proposed-casing", "cmp-only-proposed", { "line-color": C.white, "line-width": 9 });
  line("cmp-proposed", "cmp-proposed", { "line-color": C.accent, "line-width": 5 });
  line("cmp-current", "cmp-current", { "line-color": C.navy, "line-width": 2 });
  line("cmp-day", "cmp-day", { "line-color": C.accent, "line-opacity": 0.4, "line-width": 14 });

  map.addLayer({
    id: "cmp-stops",
    type: "circle",
    source: "cmp-stops",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 6, 8, 11],
      "circle-color": ["match", ["get", "set"], "same", C.navy, "proposed", C.accent, C.white],
      "circle-stroke-color": ["match", ["get", "set"], "current", C.navy, C.white],
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "cmp-numbers",
    type: "symbol",
    source: "cmp-stops",
    layout: {
      "text-field": ["get", "label"],
      "text-font": ["Noto Sans Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 5, 8, 8, 12],
      "text-allow-overlap": true,
    },
    paint: { "text-color": ["match", ["get", "set"], "current", C.navy, C.white] },
  });
}
