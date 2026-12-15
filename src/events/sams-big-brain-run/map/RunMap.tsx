import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { FiMaximize2, FiX, FiZoomOut } from "react-icons/fi";
import { BBR_FACTS } from "../data/content";
import { usePrefersReducedMotion } from "../hooks/motion";
import { useModalBehaviour } from "../hooks/useModalBehaviour";
import { describeSummary, stageEndKm, type LiveSummary } from "../live/liveData";
import type { MapView, MarkerMode } from "./mapTypes";
import "./RunMap.css";

// MapLibre, the route line and the stats panel load on demand, in their own chunk.
const RunMapView = lazy(() => import("./RunMapView"));

const ATTRIBUTION = [
  { label: "OpenFreeMap", href: "https://openfreemap.org" },
  { label: "© OpenMapTiles", href: "https://www.openmaptiles.org/" },
  { label: "© OpenStreetMap contributors", href: "https://www.openstreetmap.org/copyright" },
  { label: "Terrain: Mapzen / AWS", href: "https://github.com/tilezen/joerd/blob/master/docs/attribution.md" },
] as const;

const WIDE_QUERY = "(min-width: 900px)";
const CLOSE_MS = 240;

type RunMapProps = {
  /** Unique per map on the site. Marks this map's entry in the browser history. */
  id: string;
  /**
   * Live mode: the current summary (null while loading or when there is no data;
   * the planned route still shows). Leave out for planned mode.
   */
  summary?: LiveSummary | null;
  /** Planned mode: the route is highlighted up to the end of this day (0 = nothing yet). */
  activeDay?: number;
  /** Short line shown on the preview. Live mode writes its own if this is left out. */
  caption?: string;
  /** Shown as a small badge, e.g. "Preview data". */
  badge?: string;
  className?: string;
};

function subscribeWide(callback: () => void) {
  const mql = window.matchMedia(WIDE_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

/**
 * Open state that lives in the browser history, so the phone's back button (or back gesture)
 * closes the full-screen map instead of leaving the page, and forward re-opens it.
 */
function useHistoryOpen(id: string, onClosed: () => void) {
  const isOpenInHistory = () => (window.history.state as { bbrMap?: string } | null)?.bbrMap === id;
  const [open, setOpen] = useState(isOpenInHistory);
  const onClosedRef = useRef(onClosed);
  useEffect(() => {
    onClosedRef.current = onClosed;
  });

  useEffect(() => {
    const onPop = () => {
      const next = (window.history.state as { bbrMap?: string } | null)?.bbrMap === id;
      setOpen((prev) => {
        if (prev && !next) onClosedRef.current();
        return next;
      });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [id]);

  const show = () => {
    // Keep the router's own state fields, so it sees the same location when we come back.
    if (!isOpenInHistory()) window.history.pushState({ ...window.history.state, bbrMap: id }, "");
    setOpen(true);
  };
  const hide = () => {
    if (isOpenInHistory()) {
      window.history.back(); // the popstate handler above finishes the job
    } else {
      setOpen(false);
      onClosedRef.current();
    }
  };
  return { open, show, hide };
}

/** If the map chunk fails to load (offline, blocked), fall back to the static panel. */
class MapBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Attribution() {
  return (
    <p className="bbr-map-attribution">
      {ATTRIBUTION.map((a, i) => (
        <span key={a.href}>
          {i > 0 && " · "}
          <a href={a.href} target="_blank" rel="noopener noreferrer">
            {a.label}
          </a>
        </span>
      ))}
    </p>
  );
}

function Placeholder({ failed }: { failed: boolean }) {
  return (
    <div className="bbr-map-placeholder">
      <span className="bbr-map-placeholder-route">
        {BBR_FACTS.start} → {BBR_FACTS.finish}
      </span>
      <span>
        {failed
          ? "The map can't be shown on this device. The route and progress are listed on this page."
          : "Loading the map…"}
      </span>
    </div>
  );
}

/**
 * The run map: a non-interactive preview in the page that opens full screen.
 *
 * Inline, the canvas ignores touch, drag and wheel, so the page scrolls straight past it (no
 * gesture trap, no "use two fingers" overlay). Tapping it opens a full-screen overlay with normal
 * one-finger pan, pinch zoom and tilt. Close button, Escape and the back button all exit.
 * It is one MapLibre map throughout: the same canvas is moved between the two containers.
 */
export function RunMap({ id, summary, activeDay, caption, badge, className }: RunMapProps) {
  const planned = activeDay !== undefined;
  const reducedMotion = usePrefersReducedMotion();
  const wide = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false,
  );

  const frameRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [inlineHost, setInlineHost] = useState<HTMLDivElement | null>(null);
  const [overlayHost, setOverlayHost] = useState<HTMLDivElement | null>(null);
  const [overlayUi, setOverlayUi] = useState<HTMLDivElement | null>(null);

  const [near, setNear] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [closing, setClosing] = useState(false);
  const [origin, setOrigin] = useState<CSSProperties>({});

  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [userView, setUserView] = useState<MapView | null>(null);
  const [viewNonce, setViewNonce] = useState(0);
  const [threeD, setThreeD] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [scrubKm, setScrubKm] = useState<number | null>(null);

  /** Where the inline frame sits on screen, as insets: the overlay grows out of it and shrinks back into it. */
  const measureOrigin = () => {
    const r = frameRef.current?.getBoundingClientRect();
    if (!r) return;
    setOrigin({
      "--bbr-map-t": `${Math.max(0, r.top)}px`,
      "--bbr-map-l": `${Math.max(0, r.left)}px`,
      "--bbr-map-r": `${Math.max(0, window.innerWidth - r.right)}px`,
      "--bbr-map-b": `${Math.max(0, window.innerHeight - r.bottom)}px`,
    } as CSSProperties);
  };

  const { open, show, hide } = useHistoryOpen(id, () => {
    setSelectedDay(null);
    setScrubKm(null);
    if (reducedMotion) return;
    measureOrigin();
    setClosing(true);
    window.setTimeout(() => setClosing(false), CLOSE_MS);
  });

  const openMap = () => {
    measureOrigin();
    setNear(true);
    show();
  };

  // Escape steps back: first out of a selected stage, then out of full screen.
  const onEscape = () => {
    if (selectedDay != null) setSelectedDay(null);
    else hide();
  };
  useModalBehaviour(open, overlayRef, onEscape);

  // Don't fetch MapLibre until the map is nearly on screen.
  useEffect(() => {
    const el = frameRef.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") {
      const t = window.setTimeout(() => setNear(true), 0);
      return () => window.clearTimeout(t);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "500px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near]);

  /* ── What to draw ── */
  const state = planned ? null : (summary?.state ?? null);
  const progressKm = planned ? (activeDay > 0 ? stageEndKm(activeDay) : 0) : (summary?.progressKm ?? 0);
  const marker: MarkerMode = state === "live" ? "live" : state === "between" ? "still" : "none";
  const canFollow = marker !== "none";
  const defaultView: MapView = canFollow ? "follow" : "route";
  const view: MapView = userView === "follow" && !canFollow ? "route" : (userView ?? defaultView);
  const highlightDay = selectedDay ?? (planned && activeDay > 0 ? activeDay : null);

  const setView = useCallback((v: MapView) => {
    setUserView(v);
    if (v !== "free") setViewNonce((n) => n + 1);
    // Zooming out to the whole route leaves the picked day (and its elevation view) behind.
    if (v === "route") {
      setSelectedDay(null);
      setScrubKm(null);
    }
  }, []);
  const onUserMove = useCallback(() => setUserView("free"), []);
  const onReady = useCallback(() => setMapReady(true), []);
  const onFail = useCallback(() => setFailed(true), []);
  const selectDay = useCallback((day: number | null) => {
    setSelectedDay(day);
    if (day != null) setSheetOpen(true);
  }, []);

  const overlayShown = open || closing;
  const fullScreen = open && !!overlayHost;
  const host = overlayShown && overlayHost ? overlayHost : inlineHost;

  const announcement = planned ? (caption ?? "") : summary ? describeSummary(summary) : "";
  const chip =
    caption ??
    (summary
      ? summary.state === "before"
        ? `Starts ${BBR_FACTS.startDate}`
        : summary.state === "after"
          ? "Run complete"
          : `Day ${summary.dayNumber} of ${BBR_FACTS.days} · ${Math.round(summary.kmDone).toLocaleString("en-NZ")} km`
      : "Planned route");

  const padding = !fullScreen
    ? { top: 56, right: 28, bottom: 96, left: 28 }
    : wide
      ? { top: 72, right: 32, bottom: 96, left: 420 }
      : { top: 72, right: 20, bottom: sheetOpen ? Math.round(window.innerHeight * 0.56) : 190, left: 20 };

  const mapLabel = planned
    ? `Map of the planned route from ${BBR_FACTS.start} to ${BBR_FACTS.finish}`
    : `Map of Sam's run from ${BBR_FACTS.start} to ${BBR_FACTS.finish}`;

  return (
    <div className={`bbr-map${className ? ` ${className}` : ""}`} ref={frameRef} role="group" aria-label={mapLabel}>
      <div className="bbr-map-slot" ref={setInlineHost} aria-hidden="true" />
      {(!mapReady || failed || overlayShown) && <Placeholder failed={failed} />}

      <span className="bbr-map-chip">{chip}</span>
      {badge && <span className="bbr-map-badge">{badge}</span>}

      {/* The whole preview is the button: touches that turn into a scroll just scroll the page. */}
      <button className="bbr-map-open" type="button" onClick={openMap} disabled={failed}>
        <span className="bbr-map-open-label">
          <FiMaximize2 size={18} aria-hidden="true" />
          Explore the map
          <span className="bbr-visually-hidden"> (opens full screen)</span>
        </span>
      </button>
      <Attribution />

      <p className="bbr-visually-hidden" aria-live="polite">
        {announcement}
      </p>

      {overlayShown &&
        createPortal(
          <div
            ref={overlayRef}
            className={`bbr-map-overlay${closing ? " is-closing" : ""}${wide ? " bbr-map-overlay--wide" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={`${mapLabel}, full screen`}
            tabIndex={-1}
            style={origin}
          >
            <button className="bbr-map-close" type="button" onClick={hide} aria-label="Close map">
              <FiX size={24} aria-hidden="true" />
            </button>
            {mapReady && !failed && (
              <button
                className="bbr-map-zoomout"
                type="button"
                onClick={() => setView("route")}
                aria-label="Zoom out to the whole North Island"
                title="Zoom out to the whole North Island"
              >
                <FiZoomOut size={22} aria-hidden="true" />
              </button>
            )}
            <div className="bbr-map-slot" ref={setOverlayHost} />
            {(!mapReady || failed) && <Placeholder failed={failed} />}
            <div className="bbr-map-ui" ref={setOverlayUi} />
            <Attribution />
          </div>,
          document.body,
        )}

      {near && inlineHost && host && !failed && (
        <MapBoundary onError={onFail}>
          <Suspense fallback={null}>
            <RunMapView
              host={host}
              panelHost={fullScreen ? overlayUi : null}
              interactive={fullScreen}
              planned={planned}
              summary={summary ?? null}
              activeDay={activeDay ?? 0}
              progressKm={progressKm}
              marker={marker}
              canFollow={canFollow}
              highlightDay={highlightDay}
              selectedDay={selectedDay}
              view={view}
              viewNonce={viewNonce}
              threeD={threeD}
              padding={padding}
              scrubKm={fullScreen ? scrubKm : null}
              sheetOpen={sheetOpen || wide}
              wide={wide}
              reducedMotion={reducedMotion}
              label={mapLabel}
              onSelectDay={selectDay}
              onSetView={setView}
              onUserMove={onUserMove}
              onSetThreeD={setThreeD}
              onSetSheetOpen={setSheetOpen}
              onScrub={setScrubKm}
              onReady={onReady}
              onFail={onFail}
            />
          </Suspense>
        </MapBoundary>
      )}
    </div>
  );
}
