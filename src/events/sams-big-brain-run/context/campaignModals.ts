import { createContext, useContext, type SyntheticEvent } from "react";
import type { ContactTopic } from "../components/ContactModal";
import type { PartnerId } from "../data/content";

/**
 * Which button opened the donation form, for analytics ("hero", "sticky_bar"...).
 * Also accepts a click event, so `onClick={openDonate}` still works (recorded as the page only).
 */
export type DonateSource = string | SyntheticEvent;

export type CampaignModals = {
  openDonate: (source?: DonateSource) => void;
  openContact: (topic?: ContactTopic) => void;
  openStory: () => void;
  openGeorgie: () => void;
  openPartner: (partner: PartnerId) => void;
};

export const CampaignModalsContext = createContext<CampaignModals | null>(null);

export function useCampaignModals(): CampaignModals {
  const ctx = useContext(CampaignModalsContext);
  if (!ctx) throw new Error("useCampaignModals must be used inside <CampaignLayout>");
  return ctx;
}
