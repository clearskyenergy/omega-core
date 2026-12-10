# Grid Atlas — Due Diligence profiles (2026-11-09)

© 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

## What it is

The "Screen for" profile on `grid-atlas.html` used to only switch map layers
on. Three profiles now also run a due-diligence checklist at the pin —
the screening read Rextag sells (attributed grid layers, POI proximity,
queue routing, exportable site package), mapped to the checklists a lender
actually asks for:

| Profile (preset `dd` key) | Checklist |
|---|---|
| Tesla Supercharger (`supercharger`, new preset) | 12–16 stall DC fast-charging site: power & service, host/site, demand & competition, site risk |
| BESS (`bess`) | interconnection, market & revenue, site & safety (NFPA 855 / UL 9540A), environmental |
| Data Center / Compute (`compute`) | **the Solela / Francis Energy "Site Readiness Checklist — 1 MW Modular AI Compute Deployment"**, all eight sections in its order, with its own evidence wording |

`grid-atlas-dd.js` (ES5, pure, no DOM/network) holds the definitions and
judgement; `GridAtlasDD.run(profileKey, evidence)` returns sections, a
tally, a readiness number over the measured span and an honest verdict.
The page assembles the evidence object inside `analyze()` from its own
loaded layers and renders the result under "⛭ Due Diligence".

## Honesty rules (the whole point)

Same discipline as `analyze()`'s `wScore` and `api/grid-atlas.js`:

- **unknown** — the source was never consulted (layer off, or nothing in
  the loaded view). Not a zero, never averaged into readiness.
- **open** — a human must produce the evidence (title report, will-serve,
  carrier quote). The compute items quote the Francis checklist's own
  evidence column. A map clears nothing; the disclaimer says so.
- **pass / conditional / risk** — only on a measured reading, and every
  capacity pass still says "NOT confirmed capacity".
- Readiness = measured auto items only (pass 1, conditional ½, risk 0);
  open and unknown are counted and named beside it, never inside it.

## Pieces

- Compute carries the four IT loads from the portfolio work (75 kW,
  350 kW, 1 MW, 1.77 MW IT; facility ≈ IT × 1.25) on a selector that
  re-runs the screen in place.
- §6 Connectivity reads the last `/api/fiber-screen` result: the fiber
  evidence panel (`omega-fiber-atlas.js`) stashes it on
  `window.__gaFiberScreen` and pokes `window.__gaReanalyze()`, so an open
  checklist absorbs the server screen the moment it lands. Serviceability
  stays UNCONFIRMED in the wording either way.
- §6 also carries two rows from the FCC lookup at the pin
  (`omega-fiber-confirm.js`): *Carriers reporting fiber at the site* and
  *Incumbent telephone company of record*. The whole confirmation ladder,
  the carrier RFI and the verification package are `docs/FIBER-CONFIRMATION.md`.
- `isoQueuePortal()` (beside `utilityPortal()`) routes to the seven
  ISO/RTO interconnection queues — queue position is evidence the public
  map cannot read, so the panel links to where it lives.
- Export: ⇩ Download DD report (JSON: evidence + report + coords + time)
  and ⎙ Print — an `@media print` sheet turns the Site Analysis panel into
  the report and drops the map chrome.

## Easy to use (2026-11-09)

The pin analysis had grown to a dozen sections in a narrow rail, under two
fiber filter panels (Tommy: "it needs to be easy to use"). Now:

- **At a glance comes first.** One card under the coordinates: Power,
  Fiber, Zoning & legislation, Flood and the Checklist in a line each, then
  *Next* (who to send the carrier request to, which planning department to
  ask, which utility portal to open) and the things to copy or download.
  It makes no new judgement — every line repeats a reading made below, and
  "not measured" stays "not measured".
- **Detail sections are closed until asked for.** A line of the card opens
  and scrolls to the section it summarises; any header toggles; *Show all
  details* opens everything. What is open is remembered across the
  re-renders `analyze()` does as layers answer. Print shows every section.
- **The fiber map tools are one folded line** above the answer (open on the
  Fiber profile).
- **"What are you siting?"** leads with the three due-diligence checklists;
  layer-only presets are grouped beneath.
- **A link can open on the answer**: `?q=<address>&profile=compute|bess|supercharger`.
- **The pin looks around itself.** Layers load for the visible map only and
  an address search zooms to a few blocks, so Power read "not measured"
  until somebody zoomed out. One fetch per pin now asks the grid sources for
  ~33 km around the point. A layer switched off is still not asked.
- **The utility's figure is asked for, signed in** (2026-12-10, Tommy, of a
  Basking Ridge pin: "grid atlas is also not findding it"). The national
  hosting door wants a signed-in token and the page started no Firebase, so
  no pin was ever asked. The page now reads the session this browser already
  holds (no sign-in card, no tenant runtime, no hostname lock) and the pin
  waits for it; signed out, the Power line and Available Power say "sign in
  to read the utility's published hosting capacity". A figure the utility
  does not tie to the address (its nearest transformer point, grid cell or
  line section) reads "not confirmed for this address, verify".
- **Map / Satellite is on the map** (same day: "i need to be able to turn on
  the satelite for grid atlas here as well"). The full base switcher sits
  under Settings; the two-button control at the map's top right switches to
  the photo with place names and back, kept per browser
  (`omegaGridAtlasBase`).
- **An unknown voltage is no voltage.** HIFLD writes -999999 where it has
  none; `kvOf` reads that as nothing, so the Power line never prints
  "(-999999 kV)".

## Held by

`scripts/tests/tgridatlasdd.js` (in `npm test`): the eight compute
sections against the checklist, the evidence wording (ALTA/NSPS, 10/5
Gbps, 20–40 ft container), unknown-vs-measured honesty, the thresholds,
and the page wiring (script tag, preset `dd` keys, export/print, the
fiber-screen stash).

## Honest list of what is NOT built

- **Parcel / zoning auto-fill.** `api/parcel.js` (owner, APN, acres,
  zoning) is billing-gated and not called from this page; §1/§2 items stay
  open evidence. Wiring it in is the obvious next rung.
- **Hosting-capacity readings.** The panel routes to the utility portal;
  it never reads a number off one.
- **Queue positions.** Links only — no ISO queue dataset is bundled.
- **Wetlands / species layer** (checklist §7): open item, no NWI layer yet.
- **Traffic (AADT) for the Supercharger profile**: open item.
- **Saved checklist state.** Nothing persists; the JSON export is the
  record. No Firestore writes were added.
- **No new server endpoint, no new collection, no rules change.**
