# Notes for Claude

## Ask Owen about these next time

At the start of the next session, briefly ask about the open items below. Remove each one once it's settled.

1. **Brain Tumour Support NZ on the Raisely card** (Dec 2026). The donation flow shows Raisely "In partnership with
   Brain Tumour Support NZ". Owen is happy with it for now. Ask whether the wording is staying: BTS don't handle
   donations (the FAQ says so), and "Our charity partner" was the clearer alternative.
   Where: `BBR_FLOW_START` in `src/events/sams-big-brain-run/data/content.ts`, and `Step` in `sections/DonationFlow.tsx`.

2. **Is the proposed route confirmed?** (Dec 2026). The site now shows the proposed route (every day at least 42.2 km,
   1,188 km), labelled "Proposed route, not yet confirmed" (`ROUTE_STATUS` in `data/route.ts`). Ask whether the
   organisers have replied.
   - If it's confirmed: change `ROUTE_STATUS` back to something like "Planned route, subject to change".
   - If they keep V3 instead: restore `data/route.ts` from commit 3616a3d, then run
     `node scripts/build-route.mjs --input scripts/route-v3.geojson` (and make that the default in the script).
   - Still to confirm: that day 17 was meant to be the 42 Traverse, and the track's condition with DOC.
   - Keep the comparison page (`/sams-big-brain-run/route-compare`, local and staging only): Owen wants it for
     comparing future routes. Its `data/routeProposal.json` is still the proposal, which is now also the live route,
     so the page compares the route with itself until a new proposal replaces that file.

3. **Headline distance.** `distanceKm` is 1151, but the proposed route the site shows adds up to about 1,188 km (V3 was
   about 1,159 km). Ask whether 1151 is deliberate.

4. **Tax-deductible FAQ.** Commented out in `content.ts` until NANOS confirm the answer.
