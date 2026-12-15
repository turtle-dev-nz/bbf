/**
 * Tilt and turn, replacing MapLibre's own right-drag / Ctrl-drag rotate and two-finger pitch.
 *
 * MapLibre applies each pointer movement as a small step, so once the tilt hits its limit the
 * rest of the drag is thrown away and reversing moves the map at once. Here the camera is set
 * from where the drag started (start angle + total distance, held within the limits), so a drag
 * past the limit has to come back that far before anything moves.
 *
 * One drag turns and tilts together (sideways turns, up and down tilts), at a gentler rate than
 * MapLibre's default. Turning works like grabbing a turntable: a drag that starts below the
 * middle of the map turns it the other way to one that starts above, so the map follows the hand
 * either way. The side is picked when the drag starts and kept until it ends.
 */
import type { Map as MapLibreMap } from "maplibre-gl";

/** Pixels moved before a drag starts moving the camera (so a right-click alone does nothing) */
const LOCK_PX = 6;
const DEG_PER_PX_BEARING = 0.4;
const DEG_PER_PX_PITCH = 0.35;
const DEG_PER_PX_PITCH_TOUCH = 0.45;

type Options = {
  /** Checked at the start of every gesture: false leaves the map alone */
  enabled: () => boolean;
  /** Called once per gesture, when it starts moving: the visitor has moved the map themselves */
  onUserMove: () => void;
};

export function attachOrbitControls(map: MapLibreMap, { enabled, onUserMove }: Options): () => void {
  const canvas = map.getCanvasContainer();
  const clampPitch = (p: number) => Math.min(map.getMaxPitch(), Math.max(map.getMinPitch(), p));

  /* ── Mouse: right button, or Ctrl + left ── */
  let drag: { x: number; y: number; bearing: number; pitch: number; turn: 1 | -1; moving: boolean } | null = null;

  const onMouseDown = (e: MouseEvent) => {
    const wanted = e.button === 2 || (e.button === 0 && e.ctrlKey);
    if (!wanted || !enabled()) return;
    e.preventDefault();
    // The turn pivots on the map's centre point (which allows for the side panel and sheet padding).
    const centreY = canvas.getBoundingClientRect().top + map.project(map.getCenter()).y;
    const turn = e.clientY > centreY ? -1 : 1;
    drag = { x: e.clientX, y: e.clientY, bearing: map.getBearing(), pitch: map.getPitch(), turn, moving: false };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const onMouseMove = (e: MouseEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moving) {
      if (Math.hypot(dx, dy) < LOCK_PX) return;
      drag.moving = true;
      map.stop();
      onUserMove();
    }
    map.jumpTo({
      bearing: drag.bearing - dx * DEG_PER_PX_BEARING * drag.turn,
      pitch: clampPitch(drag.pitch - dy * DEG_PER_PX_PITCH),
    });
  };

  const onMouseUp = () => {
    drag = null;
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
  };

  // Right-drag is ours; keep the browser menu out of the way.
  const onContextMenu = (e: MouseEvent) => {
    if (enabled()) e.preventDefault();
  };

  /* ── Touch: two fingers moving up or down together tilt ── */
  let touch: { y0: number; y1: number; x0: number; x1: number; pitch: number; tilting: boolean } | null = null;

  const twoTouches = (e: TouchEvent) => (e.touches.length === 2 ? [e.touches[0], e.touches[1]] : null);

  const onTouchStart = (e: TouchEvent) => {
    const t = twoTouches(e);
    if (!t || !enabled()) {
      endTouch();
      return;
    }
    touch = { x0: t[0].clientX, y0: t[0].clientY, x1: t[1].clientX, y1: t[1].clientY, pitch: map.getPitch(), tilting: false };
  };

  const onTouchMove = (e: TouchEvent) => {
    const t = twoTouches(e);
    if (!touch || !t) return;
    const dy0 = t[0].clientY - touch.y0;
    const dy1 = t[1].clientY - touch.y1;
    if (!touch.tilting) {
      const dx = Math.max(Math.abs(t[0].clientX - touch.x0), Math.abs(t[1].clientX - touch.x1));
      const together = Math.sign(dy0) === Math.sign(dy1) && Math.min(Math.abs(dy0), Math.abs(dy1)) > LOCK_PX;
      // Both fingers sliding the same way, mostly vertical, and not spreading apart: a tilt.
      if (!together || dx > Math.min(Math.abs(dy0), Math.abs(dy1)) || Math.abs(dy0 - dy1) > 24) return;
      touch.tilting = true;
      // Pinch-zoom would fight the tilt; it comes back when the fingers lift.
      map.touchZoomRotate.disable();
      map.stop();
      onUserMove();
    }
    e.preventDefault();
    map.jumpTo({ pitch: clampPitch(touch.pitch - ((dy0 + dy1) / 2) * DEG_PER_PX_PITCH_TOUCH) });
  };

  function endTouch() {
    if (touch?.tilting && enabled()) map.touchZoomRotate.enable();
    touch = null;
  }
  const onTouchEnd = (e: TouchEvent) => {
    if (e.touches.length < 2) endTouch();
  };

  canvas.addEventListener("mousedown", onMouseDown);
  canvas.addEventListener("contextmenu", onContextMenu);
  canvas.addEventListener("touchstart", onTouchStart, { passive: true });
  canvas.addEventListener("touchmove", onTouchMove, { passive: false });
  canvas.addEventListener("touchend", onTouchEnd);
  canvas.addEventListener("touchcancel", onTouchEnd);

  return () => {
    onMouseUp();
    endTouch();
    canvas.removeEventListener("mousedown", onMouseDown);
    canvas.removeEventListener("contextmenu", onContextMenu);
    canvas.removeEventListener("touchstart", onTouchStart);
    canvas.removeEventListener("touchmove", onTouchMove);
    canvas.removeEventListener("touchend", onTouchEnd);
    canvas.removeEventListener("touchcancel", onTouchEnd);
  };
}
