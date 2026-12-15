export const ROUTES = {
  home: "/",
  samsBigBrainRun: "/sams-big-brain-run",
  theRun: "/sams-big-brain-run/the-run",
  follow: "/sams-big-brain-run/follow",
  registry: "/sams-big-brain-run/the-registry",
  faq: "/sams-big-brain-run/faq",
  georgiesStory: "/sams-big-brain-run/georgies-story",
  // Not linked from the site and marked noindex. Off in production (SHOW_LIVE_DASHBOARD in the run's config.ts). Ready for when Garmin data is available.
  liveDashboard: "/sams-big-brain-run/live-dashboard",
  // Internal, same switch as the dashboard: the current route against the proposed one.
  routeCompare: "/sams-big-brain-run/route-compare",
} as const;
