import { useId, useMemo, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { STAGES, elevationAtKm, profileBetween } from "./routeGeometry";

type Props = {
  fromKm: number;
  toKm: number;
  /** Shaded up to here (Sam's position, or the active day in planned mode) */
  progressKm: number;
  scrubKm: number | null;
  onScrub: (km: number | null) => void;
  label: string;
};

const W = 600;
const H = 190;
const PAD = { top: 12, right: 8, bottom: 28, left: 58 };

/**
 * Height along the route. Plain SVG, no chart library (same approach as the dashboard's DistanceChart).
 * Drag, hover or use the arrow keys to move a dot along the map and read off distance and height.
 */
export function ElevationProfile({ fromKm, toKm, progressKm, scrubKm, onScrub, label }: Props) {
  const clipId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const points = useMemo(() => profileBetween(fromKm, toKm), [fromKm, toKm]);

  const span = Math.max(0.001, toKm - fromKm);
  const peak = Math.max(100, ...points.map((p) => p.ele));
  const tickStep = peak > 600 ? 400 : peak > 300 ? 200 : 100;
  const top = Math.ceil(peak / tickStep) * tickStep;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (km: number) => PAD.left + ((km - fromKm) / span) * innerW;
  const y = (m: number) => PAD.top + innerH - (m / top) * innerH;

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.km).toFixed(1)},${y(p.ele).toFixed(1)}`).join("");
  const area = `${line}L${x(toKm).toFixed(1)},${y(0)}L${x(fromKm).toFixed(1)},${y(0)}Z`;

  const yTicks = [];
  for (let m = 0; m <= top; m += tickStep) yTicks.push(m);
  const kmStep = span > 600 ? 250 : span > 150 ? 50 : span > 40 ? 10 : 5;
  const xTicks = [];
  for (let km = Math.ceil(fromKm / kmStep) * kmStep; km <= toKm; km += kmStep) xTicks.push(km);
  const boundaries = STAGES.filter((s) => s.startKm > fromKm + 0.5 && s.startKm < toKm - 0.5);

  const clamp = (km: number) => Math.min(toKm, Math.max(fromKm, km));
  const kmFromPointer = (e: PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    return clamp(fromKm + ((px - PAD.left) / innerW) * span);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? span / 10 : span / 100;
    const here = scrubKm ?? clamp(progressKm);
    if (e.key === "ArrowRight" || e.key === "ArrowUp") onScrub(clamp(here + step));
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") onScrub(clamp(here - step));
    else if (e.key === "Home") onScrub(fromKm);
    else if (e.key === "End") onScrub(toKm);
    else return;
    e.preventDefault();
  };

  const shown = scrubKm != null ? clamp(scrubKm) : null;
  const readout = (km: number) => `${Math.round(km).toLocaleString("en-NZ")} km, ${Math.round(elevationAtKm(km))} m high`;
  const progress = clamp(progressKm);

  return (
    <div className="bbr-map-profile">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="slider"
        tabIndex={0}
        aria-label={`${label}. Use the arrow keys to move along the route.`}
        aria-valuemin={Math.round(fromKm)}
        aria-valuemax={Math.round(toKm)}
        aria-valuenow={Math.round(shown ?? progress)}
        aria-valuetext={readout(shown ?? progress)}
        onPointerDown={(e) => onScrub(kmFromPointer(e))}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" || e.buttons > 0) onScrub(kmFromPointer(e));
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") onScrub(null);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => onScrub(null)}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={PAD.left} y={0} width={Math.max(0, x(progress) - PAD.left)} height={H} />
          </clipPath>
        </defs>

        {yTicks.map((m) => (
          <g key={m}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(m)} y2={y(m)} className="bbr-map-profile-grid" />
            <text x={PAD.left - 8} y={y(m) + 7} textAnchor="end" className="bbr-map-profile-tick">
              {m}
            </text>
          </g>
        ))}
        {boundaries.map((s) => (
          <line key={s.day} x1={x(s.startKm)} x2={x(s.startKm)} y1={y(0)} y2={y(0) + 6} className="bbr-map-profile-day" />
        ))}
        {xTicks.map((km) => (
          <text key={km} x={x(km)} y={H - 6} textAnchor="middle" className="bbr-map-profile-tick">
            {km.toLocaleString("en-NZ")}
          </text>
        ))}

        <path d={area} className="bbr-map-profile-area" />
        <path d={area} className="bbr-map-profile-area bbr-map-profile-area--done" clipPath={`url(#${clipId})`} />
        <path d={line} className="bbr-map-profile-line" />
        <path d={line} className="bbr-map-profile-line bbr-map-profile-line--done" clipPath={`url(#${clipId})`} />

        {shown != null && (
          <g>
            <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={y(0)} className="bbr-map-profile-cursor" />
            <circle cx={x(shown)} cy={y(elevationAtKm(shown))} r={6} className="bbr-map-profile-dot" />
          </g>
        )}
      </svg>
      <p className="bbr-map-profile-readout">
        {shown != null ? readout(shown) : "Height in metres by distance in km. Drag along it to look around the route."}
      </p>
    </div>
  );
}
