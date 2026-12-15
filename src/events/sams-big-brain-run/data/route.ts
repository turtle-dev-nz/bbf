/**
 * Final route, from the "V3 SBBR 2027 complete satellite mapbook" (15 Dec 2026), km rounded.
 * The mapbook still calls the daily breaks proposed, so dates are not published here.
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

export const ROUTE_STATUS = "Planned route, subject to change";

export const ROUTE: RouteStage[] = [
  { day: 1, from: "Cape Reinga", to: "Te Kao", km: 45 },
  { day: 2, from: "Te Kao", to: "Awanui", km: 60 },
  { day: 3, from: "Awanui", to: "Mākene Road", km: 45, note: "via Raetea Forest" },
  { day: 4, from: "Mākene Road", to: "Kaikohe", km: 49 },
  { day: 5, from: "Kaikohe", to: "Nukutawhiti", km: 31 },
  { day: 6, from: "Nukutawhiti", to: "Maungakaramea", km: 51, note: "via Titoki" },
  { day: 7, from: "Maungakaramea", to: "Kaiwaka", km: 55 },
  { day: 8, from: "Kaiwaka", to: "Puhoi", km: 53, note: "via Warkworth" },
  { day: 9, from: "Puhoi", to: "Westhaven", km: 54, note: "via Devonport and the ferry" },
  { day: 10, from: "Westhaven", to: "Pukekohe", km: 57 },
  { day: 11, from: "Pukekohe", to: "Rangiriri", km: 49 },
  { day: 12, from: "Rangiriri", to: "Waikato Hospital", km: 52, note: "via Huntly" },
  { day: 13, from: "Waikato Hospital", to: "Ōtorohanga", km: 57, note: "via Pirongia" },
  { day: 14, from: "Ōtorohanga", to: "Kopaki", km: 47, note: "via Te Kūiti" },
  { day: 15, from: "Kopaki", to: "Ongarue", km: 37 },
  { day: 16, from: "Ongarue", to: "Owhango", km: 50, note: "via Taumarunui" },
  { day: 17, from: "Owhango", to: "National Park", km: 21 },
  { day: 18, from: "National Park", to: "Horopito", km: 41 },
  { day: 19, from: "Horopito", to: "Kakatahi", km: 52, note: "via Raetihi" },
  { day: 20, from: "Kakatahi", to: "Mangamahu Road", km: 35 },
  { day: 21, from: "Mangamahu Road", to: "Bulls", km: 51, note: "via Marton" },
  { day: 22, from: "Bulls", to: "Foxton", km: 37 },
  { day: 23, from: "Foxton", to: "Te Horo", km: 52, note: "via Ōtaki" },
  { day: 24, from: "Te Horo", to: "Pukerua Bay", km: 39, note: "via Paekākāriki" },
  { day: 25, from: "Pukerua Bay", to: "Scots College, Wellington", km: 41, note: "via Porirua" },
];

/** Sum of the rounded stages. Blurbs use BBR_FACTS.distanceKm (content.ts), the rounded headline figure. */
export const ROUTE_TOTAL_KM = ROUTE.reduce((sum, stage) => sum + stage.km, 0);
