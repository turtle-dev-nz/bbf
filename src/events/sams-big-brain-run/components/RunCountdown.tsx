import { useEffect, useState } from "react";
import { runPhase, runPhaseLabel } from "../data/runPhase";
import "./RunCountdown.css";

/** "40 days to go" / "Day 12 of 25" chip. Re-checks hourly so an open tab rolls over at NZ midnight. */
export function RunCountdown({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const [phase, setPhase] = useState(() => runPhase());

  useEffect(() => {
    const id = window.setInterval(() => setPhase(runPhase()), 60 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span className={`bbr-countdown bbr-countdown--${tone} bbr-countdown--${phase.phase}`}>
      {phase.phase === "during" && <span className="bbr-countdown-live" aria-hidden="true" />}
      {runPhaseLabel(phase)}
    </span>
  );
}
