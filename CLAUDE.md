# Notes for Claude

## Ask Owen about these next time

At the start of the next session, briefly ask about the open items below. Remove each one once it's settled.

1. **Brain Tumour Support NZ on the Raisely card** (Dec 2026). The donation flow shows Raisely "In partnership with
   Brain Tumour Support NZ". Owen is happy with it for now. Ask whether the wording is staying: BTS don't handle
   donations (the FAQ says so), and "Our charity partner" was the clearer alternative.
   Where: `BBR_FLOW_START` in `src/events/sams-big-brain-run/data/content.ts`, and `Step` in `sections/DonationFlow.tsx`.

2. **Which route is final** (Dec 2026). On the current route, 8 of 25 days are under 42.2 km. A proposed route that fixes
   this is at `/sams-big-brain-run/route-compare` (local and staging only). Ask whether the organisers have replied.
   - If it's approved: update `scripts/route-v3.geojson` and `data/route.ts`, then run `node scripts/build-route.mjs`.
   - Either way, delete the comparison page and `data/routeProposal.json` once it's decided.
   - Still to confirm: that day 17 was meant to be the 42 Traverse, and the track's condition with DOC.

3. **Headline distance.** `distanceKm` is 1151, but the current route's days add up to about 1,159 km (the proposal is
   1,188 km). Ask whether 1151 is deliberate.

4. **Tax-deductible FAQ.** Commented out in `content.ts` until NANOS confirm the answer.
