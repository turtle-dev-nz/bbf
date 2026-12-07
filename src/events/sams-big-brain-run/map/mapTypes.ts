/** Types shared by the eager map shell and the lazy MapLibre chunk. No imports, on purpose. */

/** route: the whole route in frame. follow: tilted, close, ahead of Sam. free: wherever the visitor panned. */
export type MapView = "route" | "follow" | "free";

/** live: pulsing (session in progress). still: shown, not pulsing. none: no marker (before the run, planned mode). */
export type MarkerMode = "live" | "still" | "none";
