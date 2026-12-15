import { createContext, useContext } from "react";
import type { CampaignStatsState } from "../hooks/useCampaignStats";

/** Live total / supporters, fetched once in CampaignLayout and shared by every campaign page. */
export const CampaignStatsContext = createContext<CampaignStatsState | null>(null);

export function useCampaignStatsContext(): CampaignStatsState {
  const ctx = useContext(CampaignStatsContext);
  if (!ctx) throw new Error("useCampaignStatsContext must be used inside <CampaignLayout>");
  return ctx;
}
