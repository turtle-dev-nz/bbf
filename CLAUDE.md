# Notes for Claude

## Ask Owen about these next time

At the start of the next session, briefly ask about the open items below. Remove each one once it's settled.

1. **Brain Tumour Support NZ in the donation flow** (Dec 2026). The flow shows Raisely "In partnership with
   Brain Tumour Support NZ", then NANOS. BTS (per Sarah at BTS, 20 Dec 2026) hold the donations in a separate SBBR
   account until the end of the run, then transfer them to NANOS, and issue the receipts. Ask whether BTS should be
   its own step between Raisely and NANOS instead of a note on the Raisely card.
   Where: `BBR_FLOW_START` in `src/events/sams-big-brain-run/data/content.ts`, and `Step` in `sections/DonationFlow.tsx`.

2. **Is the proposed route confirmed?** (Dec 2026). The site now shows the proposed route (every day at least 42.2 km,
   1,188 km), labelled "Proposed route, not yet confirmed" (`ROUTE_STATUS` in `data/route.ts`). Ask whether the
   organisers have replied.
   - If it's confirmed: change `ROUTE_STATUS` back to something like "Planned route, subject to change".
   - If they keep V3 instead: restore `data/route.ts` from commit 3616a3d, then run
     `node scripts/build-route.mjs --input scripts/route-v3.geojson` (and make that the default in the script).
   - Still to confirm: that day 17 was meant to be the 42 Traverse, and the track's condition with DOC.
   - Keep the comparison page (`/sams-big-brain-run/route-compare`, local and staging only) until things are settled.
     It reads only `data/routeProposal.json`: `current` is the V3 route, `stages` the proposed one. It doesn't use the
     live route, so it stays the same whichever route the public site shows.

3. **Headline distance.** `distanceKm` is 1151, but the proposed route the site shows adds up to about 1,188 km (V3 was
   about 1,159 km). Ask whether 1151 is deliberate.