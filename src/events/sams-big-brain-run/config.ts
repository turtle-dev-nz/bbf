/**
 * Runtime endpoints for Sam's Big Brain Run.
 *
 * Each value can be overridden at build time with a Vite env var (see .env.example),
 * so a redeployed Apps Script URL doesn't need a code change.
 */

const env = import.meta.env;

/** Apps Script web app: GET returns { success, total, supporterCount, recent[] }. */
export const CAMPAIGN_STATS_URL: string =
  env.VITE_CAMPAIGN_STATS_URL ||
  "https://script.google.com/macros/s/AKfycbxaa74fDnM3RfBfCH-sEscrcNkMvoS212XpiI_07LcaRyv0XSnBowLoeMSeoVBXzcF8/exec";

/** Apps Script web app that forwards contact-form messages by email. Empty = fall back to mailto. */
export const CONTACT_FORM_URL: string = env.VITE_CONTACT_FORM_URL ?? "";

/** Read-only proxy that returns normalised run data (Garmin, once access is set up). Empty = mock data. */
export const LIVE_DATA_URL: string = env.VITE_LIVE_DATA_URL ?? "";

/**
 * Raisely donation form, loaded as a plain iframe (not the embed script) so it can fill a
 * full-screen sheet on mobile. Raisely supports iframing `<campaign>.raisely.com/embed`.
 */
export const RAISELY_EMBED_URL: string = env.VITE_RAISELY_EMBED_URL || "https://sams-big-brain-run.raisely.com/embed";

/**
 * Optional muted hero loop (MP4/WebM, ideally < 2 MB, ~6-10 s). Empty = still photo.
 * Visitors with "reduce motion" always get the photo.
 */
export const HERO_VIDEO_URL: string = env.VITE_HERO_VIDEO_URL ?? "";

/**
 * Turn on when the run starts and the Follow page shows live data: the nav item is renamed
 * "Live Tracking". Until then it's "Follow Sam".
 */
export const LIVE_TRACKING_ON: boolean = env.VITE_LIVE_TRACKING === "true";

/**
 * Donors can give to NANOS, to the campaign itself (crew, documentary, fuel...), or split between
 * them (Raisely designations). On: the site shows both routes and its money wording covers both.
 * Off: the original "100% of donations go to NANOS" wording and single route.
 * Change it here, or set VITE_SPLIT_DONATIONS=false at build time.
 */
export const SPLIT_DONATIONS_ON: boolean = (env.VITE_SPLIT_DONATIONS ?? "true") !== "false";

/** Turn on once crew photos and bios are collected: shows The Crew on The Run page and in the footer. */
export const SHOW_CREW: boolean = env.VITE_SHOW_CREW === "true";

/**
 * Internal live dashboard (/live-dashboard). On in local dev; elsewhere only when
 * VITE_SHOW_LIVE_DASHBOARD=true at build time (the staging deploy sets it). Off = "page not found".
 */
export const SHOW_LIVE_DASHBOARD: boolean = import.meta.env.DEV || import.meta.env.VITE_SHOW_LIVE_DASHBOARD === "true";

/** Promo video in the documentary section (Vimeo player, square). */
export const DOCUMENTARY_VIDEO_URL = "https://player.vimeo.com/video/1252575724?autopause=0&player_id=0&app_id=58479";

/** The studio making the film. They handle media, so media links go to their contact section. */
export const PEOPLE_WITH_IDEAS_URL = "https://peoplewithideas.co.nz/#contact";

export const CONTACT_EMAIL = "hello@bigbrainfoundation.org";
