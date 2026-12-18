/**
 * Proposed route, NOT YET CONFIRMED: the organisers' "V3 SBBR 2027 complete satellite mapbook" (15 Dec 2026)
 * with eight day breaks moved and the 42 Traverse restored on day 17, so every day is at least 42.2 km. Km rounded.
 * The V3 list as it was is in git (commit 3616a3d). Dates are not published.
 *
 * The map's line comes from routeTrack.json (built by scripts/build-route.mjs), not from this list.
 */
export type RouteStage = {
  day: number;
  from: string;
  to: string;
  /** Planned distance in km, ferry not included */
  km: number;
  note?: string;
};

export const ROUTE_STATUS = "Proposed route, not yet confirmed";

export const ROUTE: RouteStage[] = [
  { day: 1, from: "Cape Reinga", to: "Te Kao", km: 45 },
  { day: 2, from: "Te Kao", to: "Awanui", km: 60 },
  { day: 3, from: "Awanui", to: "Mākene Road", km: 45, note: "via Raetea Forest" },
  { day: 4, from: "Mākene Road", to: "Kaikohe", km: 49 },
  { day: 5, from: "Kaikohe", to: "Mangakahia Road, near Parakao", km: 43 },
  { day: 6, from: "Mangakahia Road, near Parakao", to: "Paparoa Road, near Tauraroa", km: 44, note: "via Titoki" },
  { day: 7, from: "Paparoa Road, near Tauraroa", to: "Kaiwaka", km: 49 },
  { day: 8, from: "Kaiwaka", to: "Puhoi", km: 53, note: "via Warkworth" },
  { day: 9, from: "Puhoi", to: "Westhaven", km: 54, note: "via Devonport and the ferry" },
  { day: 10, from: "Westhaven", to: "Pukekohe", km: 57 },
  { day: 11, from: "Pukekohe", to: "Rangiriri", km: 49 },
  { day: 12, from: "Rangiriri", to: "Waikato Hospital", km: 52, note: "via Huntly" },
  { day: 13, from: "Waikato Hospital", to: "Ōtorohanga", km: 57, note: "via Pirongia" },
  { day: 14, from: "Ōtorohanga", to: "Kopaki", km: 47, note: "via Te Kūiti" },
  { day: 15, from: "Kopaki", to: "Ongarue Back Road", km: 43, note: "via Ongarue" },
  { day: 16, from: "Ongarue Back Road", to: "Owhango", km: 43, note: "via Taumarunui" },
  { day: 17, from: "Owhango", to: "Kapoors Road, SH47", km: 46, note: "via the 42 Traverse" },
  { day: 18, from: "Kapoors Road, SH47", to: "Horopito", km: 45, note: "via National Park" },
  { day: 19, from: "Horopito", to: "SH4, north of Kakatahi", km: 44, note: "via Raetihi" },
  { day: 20, from: "SH4, north of Kakatahi", to: "Mangamahu Road", km: 43 },
  { day: 21, from: "Mangamahu Road", to: "SH3, north of Bulls", km: 45, note: "via Marton" },
  { day: 22, from: "SH3, north of Bulls", to: "Foxton", km: 43 },
  { day: 23, from: "Foxton", to: "Ōtaki", km: 46 },
  { day: 24, from: "Ōtaki", to: "Pukerua Bay", km: 44, note: "via Paekākāriki" },
  { day: 25, from: "Pukerua Bay", to: "Scots College, Wellington", km: 42, note: "via Porirua" },
];

/** Sum of the rounded stages. Blurbs use BBR_FACTS.distanceKm (content.ts), the rounded headline figure. */
export const ROUTE_TOTAL_KM = ROUTE.reduce((sum, stage) => sum + stage.km, 0);
