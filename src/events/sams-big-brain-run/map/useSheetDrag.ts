import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Drag for the phone bottom sheet, after the Komit app's sheet (vaul):
 * - the sheet follows the finger on its handle;
 * - on release, a flick, or a drag more than a quarter of the way, opens or closes it, and
 *   anything less springs back;
 * - with the details scrolled to the top, dragging down on them closes the sheet too;
 * - a tap on the handle still toggles it.
 *
 * The sheet is always laid out at its open height; closed, the dock (the map buttons and the
 * sheet together) slides down so only the handle shows. Moving the dock, not just the sheet,
 * keeps the map buttons sitting on top of it the whole way.
 */
const EASE = "0.5s cubic-bezier(0.32, 0.72, 0, 1)"; // vaul's
/** px per ms: a release faster than this is a flick */
const FLICK = 0.4;
/** Share of the travel a slow drag needs to change state */
const THRESHOLD = 0.25;
/** px moved before a press becomes a drag */
const SLOP = 4;

type Options = {
  enabled: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reducedMotion: boolean;
};

export function useSheetDrag({ enabled, open, onOpenChange, reducedMotion }: Options) {
  const dockRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const draggedAt = useRef(-Infinity);
  const placedOnce = useRef(false);

  const latest = useRef({ open, onOpenChange, reducedMotion });
  useEffect(() => {
    latest.current = { open, onOpenChange, reducedMotion };
  });

  /** How far down the dock sits when closed: everything but the handle (and the safe area under it). */
  const closedOffset = () => {
    const sheet = sheetRef.current;
    const head = headRef.current;
    if (!sheet || !head) return 0;
    const padBottom = parseFloat(getComputedStyle(sheet).paddingBottom) || 0;
    return Math.max(0, sheet.offsetHeight - head.offsetHeight - padBottom);
  };

  const place = (offset: number, animate: boolean) => {
    const dock = dockRef.current;
    if (!dock) return;
    dock.style.transition = animate && !latest.current.reducedMotion ? `transform ${EASE}` : "none";
    dock.style.transform = `translate3d(0, ${offset}px, 0)`;
  };

  const resting = () => (latest.current.open ? 0 : closedOffset());

  // Settle into place when the open state changes (before paint, so it never flashes open).
  useLayoutEffect(() => {
    const dock = dockRef.current;
    if (!enabled) {
      placedOnce.current = false;
      if (dock) dock.style.transform = dock.style.transition = "";
      return;
    }
    place(open ? 0 : closedOffset(), placedOnce.current);
    placedOnce.current = true;
  }, [enabled, open]);

  useEffect(() => {
    const dock = dockRef.current;
    const sheet = sheetRef.current;
    const head = headRef.current;
    const body = bodyRef.current;
    if (!enabled || !dock || !sheet || !head || !body) return;

    let drag: { startY: number; startOffset: number; startOpen: boolean; moved: boolean; samples: [number, number][] } | null =
      null;

    const currentOffset = () => new DOMMatrixReadOnly(getComputedStyle(dock).transform).m42;

    const start = (y: number) => {
      drag = { startY: y, startOffset: currentOffset(), startOpen: latest.current.open, moved: false, samples: [] };
    };

    // Times come from the events themselves, not from when they're handled: on a busy frame
    // (3D terrain drawing) handling lags, and a flick would otherwise read as a slow drag.
    const move = (y: number, t: number) => {
      if (!drag) return false;
      const dy = y - drag.startY;
      if (!drag.moved) {
        if (Math.abs(dy) < SLOP) return false;
        drag.moved = true;
      }
      const max = closedOffset();
      let offset = drag.startOffset + dy;
      // Past fully open it resists, like pulling on elastic; past closed it stops.
      if (offset < 0) offset = -Math.min(40, Math.sqrt(-offset) * 3);
      if (offset > max) offset = max;
      place(offset, false);
      drag.samples.push([t, y]);
      // Speed is measured over the last 100 ms of the drag.
      while (drag.samples.length > 2 && t - drag.samples[0][0] > 100) drag.samples.shift();
      return true;
    };

    const end = () => {
      const d = drag;
      drag = null;
      if (!d?.moved) return;
      draggedAt.current = performance.now();
      const first = d.samples[0];
      const last = d.samples[d.samples.length - 1];
      const velocity = first && last && last[0] > first[0] ? (last[1] - first[1]) / (last[0] - first[0]) : 0;
      const max = closedOffset();
      const offset = currentOffset();
      let nextOpen: boolean;
      if (velocity < -FLICK) nextOpen = true;
      else if (velocity > FLICK) nextOpen = false;
      else if (d.startOpen) nextOpen = offset < max * THRESHOLD;
      else nextOpen = offset < max * (1 - THRESHOLD);
      if (nextOpen !== latest.current.open) latest.current.onOpenChange(nextOpen);
      else place(resting(), true); // spring back
    };

    /* Handle: pointer events (mouse or touch), captured so the drag survives leaving it. */
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      head.setPointerCapture(e.pointerId);
      start(e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (drag) move(e.clientY, e.timeStamp);
    };
    const onPointerUp = () => end();

    /* Details: touch events, so a drag down can take over from scrolling once it's at the top. */
    let touch: { y: number; engaged: boolean | null } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      touch = e.touches.length === 1 ? { y: e.touches[0].clientY, engaged: null } : null;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!touch || e.touches.length !== 1) return;
      const y = e.touches[0].clientY;
      if (touch.engaged === null) {
        const dy = y - touch.y;
        if (Math.abs(dy) < SLOP) return;
        touch.engaged = latest.current.open && body.scrollTop <= 0 && dy > 0;
        if (touch.engaged) start(touch.y);
      }
      if (!touch.engaged) return;
      e.preventDefault();
      move(y, e.timeStamp);
    };
    const onTouchEnd = () => {
      if (touch?.engaged) end();
      touch = null;
    };

    // Content changing size (a day card opening, say) moves the closed resting spot.
    const resize = new ResizeObserver(() => {
      if (!drag) place(resting(), false);
    });
    resize.observe(sheet);

    head.addEventListener("pointerdown", onPointerDown);
    head.addEventListener("pointermove", onPointerMove);
    head.addEventListener("pointerup", onPointerUp);
    head.addEventListener("pointercancel", onPointerUp);
    body.addEventListener("touchstart", onTouchStart, { passive: true });
    body.addEventListener("touchmove", onTouchMove, { passive: false });
    body.addEventListener("touchend", onTouchEnd);
    body.addEventListener("touchcancel", onTouchEnd);
    return () => {
      resize.disconnect();
      head.removeEventListener("pointerdown", onPointerDown);
      head.removeEventListener("pointermove", onPointerMove);
      head.removeEventListener("pointerup", onPointerUp);
      head.removeEventListener("pointercancel", onPointerUp);
      body.removeEventListener("touchstart", onTouchStart);
      body.removeEventListener("touchmove", onTouchMove);
      body.removeEventListener("touchend", onTouchEnd);
      body.removeEventListener("touchcancel", onTouchEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers read refs only
  }, [enabled]);

  /** True straight after a drag: the click that follows the release isn't a tap. */
  const consumeClick = () => performance.now() - draggedAt.current < 350;

  return { dockRef, sheetRef, headRef, bodyRef, consumeClick };
}
