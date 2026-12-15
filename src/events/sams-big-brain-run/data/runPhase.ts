import { BBR_FACTS } from "./content";

/** Start date in New Zealand (YYYY-MM-DD). Day 1 of the run. */
export const RUN_START_ISO = "2027-01-16";

export type RunPhase =
  | { phase: "before"; daysToGo: number }
  | { phase: "during"; day: number }
  | { phase: "after" };

/** Today's calendar date in New Zealand, as days since the epoch (so the count ticks over at NZ midnight). */
function nzDayNumber(now: Date): number {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Pacific/Auckland",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return Date.parse(`${ymd}T00:00:00Z`) / 86_400_000;
}

export function runPhase(now = new Date()): RunPhase {
  const start = Date.parse(`${RUN_START_ISO}T00:00:00Z`) / 86_400_000;
  const diff = nzDayNumber(now) - start;
  if (diff < 0) return { phase: "before", daysToGo: -diff };
  if (diff < BBR_FACTS.days) return { phase: "during", day: diff + 1 };
  return { phase: "after" };
}

/** Short status line: "40 days to go", "Starts tomorrow", "Day 12 of 25", "Run complete". */
export function runPhaseLabel(p: RunPhase): string {
  switch (p.phase) {
    case "before":
      return p.daysToGo === 1 ? "Starts tomorrow" : `${p.daysToGo} days to go`;
    case "during":
      return `Day ${p.day} of ${BBR_FACTS.days}`;
    case "after":
      return "Run complete";
  }
}
