import { useMemo } from "react";
import { createPortal } from "react-dom";
import type { PaddingOptions } from "maplibre-gl";
import type { LiveSummary } from "../live/liveData";
import { etaModel } from "./eta";
import { MapPanel } from "./MapPanel";
import RunMapCanvas from "./RunMapCanvas";
import type { MapView, MarkerMode } from "./mapTypes";

export type RunMapViewProps = {
  host: HTMLElement;
  /** Where the full-screen controls and stats go. Null while inline. */
  panelHost: HTMLElement | null;
  interactive: boolean;
  planned: boolean;
  summary: LiveSummary | null;
  activeDay: number;
  progressKm: number;
  marker: MarkerMode;
  canFollow: boolean;
  highlightDay: number | null;
  selectedDay: number | null;
  view: MapView;
  viewNonce: number;
  threeD: boolean;
  padding: PaddingOptions;
  scrubKm: number | null;
  sheetOpen: boolean;
  wide: boolean;
  reducedMotion: boolean;
  label: string;
  onSelectDay: (day: number | null) => void;
  onSetView: (view: MapView) => void;
  onUserMove: () => void;
  onSetThreeD: (on: boolean) => void;
  onSetSheetOpen: (open: boolean) => void;
  onScrub: (km: number | null) => void;
  onReady: () => void;
  onFail: () => void;
};

/** Everything that needs MapLibre or the route line. Loaded lazily by RunMap. */
export default function RunMapView(props: RunMapViewProps) {
  const eta = useMemo(() => etaModel(props.summary), [props.summary]);
  return (
    <>
      <RunMapCanvas
        host={props.host}
        interactive={props.interactive}
        progressKm={props.progressKm}
        marker={props.marker}
        highlightDay={props.highlightDay}
        selectedDay={props.selectedDay}
        view={props.view}
        viewNonce={props.viewNonce}
        threeD={props.threeD}
        padding={props.padding}
        scrubKm={props.scrubKm}
        eta={eta}
        reducedMotion={props.reducedMotion}
        label={props.label}
        onSelectDay={props.onSelectDay}
        onUserMove={props.onUserMove}
        onReady={props.onReady}
        onFail={props.onFail}
      />
      {props.panelHost && createPortal(<MapPanel {...props} />, props.panelHost)}
    </>
  );
}
