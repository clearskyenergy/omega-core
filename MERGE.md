# MERGE.md — how omega-core was assembled from 16 legacy repos

## Site Finder: ComEd's battery map, four views, every shape opening its record (2026-12-31)

Tommy, of the Google map he keeps for Solela: the Site Finder should have the
same data and details, without that map's 12 Solela sites.

- The map's 1,361 ComEd records were compared with the live service and are the
  same records, so nothing was imported. `omega-comed-layers.js` `M.battery`
  draws the same views live: townships, sections, feeders over 1,000 kW, every
  feeder in view (the South Side's 159 among them).
- Coloured by BESS_HC in that map's four bands. Sizing is unchanged: a battery
  is still sized on net load capacity (`M.sizeOf`), and no card, pin or ledger
  reads this layer. The popup prints both sides under ComEd's names.
- A shape is found from the map's own click (`batteryHit`), because the listing
  dots' canvas lies over every shape. The popup's *Check this spot* drops the pin.
- The Hosting capacity shading steps aside while a view is on (orange means the
  opposite there) and comes back after. Off by default, remembered per browser.
- The phone app (`portals/sitefinder-app`) has the same four views from the same
  file, as switches under its map. A tapped shape opens ComEd's record in a sheet
  over the tab bar (its map is 170 px tall, a popup is not). Its service worker no
  longer keeps ComEd's answers: they are megabytes each and must never be stale.
- Tests: `scripts/tests/tbatterymap.js`, and the phone's in `scripts/test-sitefinder-app.js`.

## Omega Maximus: the photo under a plan is the ground the plan draws (2026-12-29)

Found making three real 10% sets in the editor.

- `omega-editor-v2-aerial.js`: the photo was asked for in degrees at the
  sheet's pixel shape. The service widens such a box to fit the picture, so
  the photo covered more ground than the sheet and sat squeezed and shifted
  under right linework (the plot plan in the permit set too). It is asked
  for in metres now, at the box's own proportions.
- Esri World Imagery answers no export past 1,024 px, so the sharper photo
  always failed and the coarse one was used. It is read in pieces and laid on
  one canvas, never finer than its imagery, and smoothed for enlarged plans.
- `omega-editor-v2-tenpct.js`: lot lines in red; a battery group lettered once
  where its units are too small; dimensions a group, never across groups; an
  enlarged plan a group on EE 1.1 for two to four groups; several county
  parcels all numbered and their areas added; a named shape (a concrete pad)
  in the legend; nothing closer than 1 in = 4 ft.
- Tests: `scripts/tests/teditorv2tenpct.js`.

## Omega Maximus: the 10% design as PowerPoint, a system a meter, typed protection settings (2026-12-29)

- `omega-editor-v2-sheets.js` `toPptx(built)`: any sheet set as a .pptx,
  a slide a sheet at the sheet's size. Lines, boxes, circles, text (turned
  text included) and photos are separate editable shapes; a photo used on
  several sheets is stored once. The file is a stored ZIP written in the
  module (CRC-32 and all), so the editor loads no library for it.
- Outputs, 10% design row: **PowerPoint** beside PDF and DXF.
- `omega-editor-v2-tenpct.js`: three more typed details. Battery units on
  each meter gives EE 1.2 one single-line a meter, each rated by the permit
  set's own analysis of those units alone and keeping the units' plan tags;
  a count that does not match the drawing draws one system and says why.
  Protection settings print only as typed, with the source typed. No
  setting, meter number or split is supplied by the file.
- Tests: `scripts/tests/teditorv2tenpct.js` unzips the PowerPoint and counts
  every line, text and photo against the sheets; `check:editor-v2`
  downloads it from the row.
- The two layout sheets ask Esri World Imagery first (as the proposal's
  site plan does), at 2,400 px, and fall back to the USGS photo; each sheet
  prints the credit of the photo it carries, and only the USGS photo is
  called public domain. On a photo, linework is drawn heavier over a white
  edge, tags are larger, and EE 1.1 dimensions the battery units overall.
  A project still named "Untitled site" no longer prints that on the cover.
- `omega-sha-doc.js` (the site host agreement's Schedule B-1): equipment
  names no longer overlap (above, then below, then a row out with a
  leader), and the title, scale bar and north arrow sit on a backing.
- Not built: a per-unit choice of meter (the split is by tag order).

## Omega Maximus: a 10% design set from Outputs (2026-12-29)

Tommy: "make sure when i do the output and permit plot plan, there is an
option in the editor deluxe to do a 10% and it needs to generate exactly what
you just made for that specific location", then "it needs to be 100% accurate".

- **Outputs › 10% design** (Preview, PDF, DXF), under the permit set. Seven
  sheets: CO 0.0 cover with a vicinity photo, GN 0.1 general notes, EE 1.0
  site layout, EE 1.1 BESS layout, EE 1.2 single-line, EE 1.3 three-line,
  DS 1.0 specifications, each with a drawing title block down the right edge.
- **Accurate means read, never supplied.** `omega-editor-v2-tenpct.js` prints
  a value from the drawing or the project record, or prints "Not on the
  project". It names no utility, code edition, make, model, weather figure
  or trip setting of its own, and an assumed voltage, phase or power factor
  says so. The megawatts are the placed units summed; the ratings and the
  single-line are the permit set's own model and diagram.
- **10% design details** is where a person types what only a person knows
  (developer, prepared by, EPC, approved by, parcel owner, meter numbers,
  adopted codes, ASHRAE, risk category, wind, snow); kept on
  `doc.drawing.tenPct` and saved with the project.
- **Photos are registered or absent.** Each sheet's photo is read from the
  U.S. Geological Survey for the exact box the sheet draws
  (`Aerial.fetchBox`) and is used only on that box.
- The sheet engine gained turned text (`rot`) and a `kit` for a second sheet
  set; the permit set's own output is unchanged.
- Not built: a PowerPoint file, one service per meter on the single-line,
  the manufacturer's datasheet page.
- `scripts/tests/teditorv2tenpct.js` (in `npm run test:editor-v2-outputs`),
  and `npm run check:editor-v2` types a developer and reads it out of the PDF.

## Grid Atlas asks the utility at the pin, and has Satellite on the map (2026-12-10)

Tommy, of 3048 Valley Rd, Basking Ridge NJ, opened from the Site Finder: "grid
atlas is also not findding it and also i need to be able to turn on the
satelite for grid atlas here as well".

- **Why nothing was read.** `hcEnsure` (#466) asks `OmegaGridVerdict.hosting`,
  which needs a Firebase token; `grid-atlas.html` never started Firebase, so
  the call was refused before it left the page on every host and the refusal
  was drawn as nothing. The page now starts Firebase Auth only to read the
  session already held on the host (`hcAuthStart`; no tenant runtime, no
  sign-in card), the pin waits for it, and signed out says so.
- **Verify.** A figure whose source is not resolved at the address
  (`source.addressResolved !== true`: JCP&L's nearest transformer point, a
  grid cell) is the utility's own figure and reads "not confirmed for this
  address, verify", as the Site Finder's cards do.
- **Satellite.** A Map / Satellite control on the map (`#mapBase`), over the
  same `BASEMAPS` the Settings switcher uses; the choice is kept per browser.
- **-999999 kV.** HIFLD's unknown voltage is read through `kvOf` as none.
- `scripts/tests/tgridatlashosting.js` (33 checks): the wait on the session,
  signed in and out, the Verify words, the voltage, the control.

## Site Finder: an address goes where it says (2026-12-10)

Tommy, of "3048 valley rd basking new jersey 07920" opening in Chicago under ComEd: "it should take me
on the map to whatever site/ address i type". `clearsky-sitefinder.html`'s search ladder added ", IL, USA"
to anything that did not say Illinois and took the first answer, so a New Jersey address became a Chicago
point, the row read "IL", and ComEd's circuit was read for it.

- `placeOf()` reads the state a person typed (its name, or its two letters at the end) and the state the
  ZIP belongs to (`stateOfZip`, USPS prefixes); `stateOfMatch()` reads the state of a geocoder's match.
- The ladder asks the address set out as street, town, ST ZIP and as street, ST ZIP (a town typed short
  fails as a town), never adds a state to an address that carries one, and refuses a match in another
  state. Illinois is added only to an address with no state and no ZIP.
- An address with no state and no ZIP is looked for where the map is (the view, widened, is the
  geocoder's preferred box); Illinois is added only while the map is over ComEd's territory.
- The checked-address row carries the geocoder's state. Outside ComEd the card already asks the national
  door for the point's own utility; that path is unchanged.
- `geocodeOne(…, parts, state)`: a record being corrected uses its own state (or its ZIP's), and
  `fixOnePin` refuses a match in another state.
- **Census is asked by script callback.** It sends no cross-origin header, so the page's request to it had
  always failed in a browser and every search fell to OpenStreetMap (3048 Valley Rd, Basking Ridge landed on
  the town centre). `format=jsonp` is readable; checked live: Census returns the building for every form.
- Held by the search pass at the end of `scripts/test-sitefinder-ui.js` (fails on the old page).

- **The card names the utility and the address the pin is on** (same day, Tommy: "it is only saying PJM but not
  saying on the card the utility servicing that site"): the serving utility is a chip beside the market tag
  (`utilityChipHtml`), and "Verify with" names it. A searched address wears the geocoder's matched address (street,
  town, state, ZIP), not what was typed. A utility that did not answer is said, with who was asked and Try again
  (`r.natMiss`), never "Reading" for ever. A zero that is not confirmed at the address, or a range whose low end is
  zero, is to verify (`softZero`): never "Not this one", never a red 0 kW pin.
## The utility's hosting capacity reaches Solela's screening, reports and Grid Atlas (2026-12-10)

Tommy: "get it all done also i want to make sure this data all gets reflected
into the IRR tool for solela when we run reports and screening and also when
we use the grid atlas, this data is all very important".

- **A bug, fixed: the portfolio screen never took the utility's figure.**
  `api/_lib/portfolio/grid-screen.js fromHosting` read the national door's
  `best` as the circuit itself. The door (`api/hosting-capacity.js compose`)
  answers `best` as an INDEX into `circuits[]`; only the test fixture had the
  other shape, so on the real door every screened site kept `coverage: 'read'`
  with no figure. It now reads the door's own shape and
  `scripts/tests/tgridscreen.js` G04 runs the real `compose` into it.
- **What a screened site now carries** (`screen.hosting`): every side the
  utility publishes (load, generation, storage), its range, queue, restrictions
  as notes, the circuit and substation, the source, whether it is the utility's
  own feed at the point (`direct`), and `verify`: "Verify with <utility>: no
  hosting capacity figure was read from the utility's own feed at this point"
  where none is, or "confirm the serving utility with a bill" where more than
  one utility is mapped. `diligence.js cleanScreen` keeps it; `assess.js
  powerOf` puts it on the assessment (`power.hosting`, or `power.hostingVerify`
  with a line under what to verify) and flags a size above the utility's load
  figure and above its storage or generation figure; the card and the printed
  diligence report (`omega-portfolio-assess.js hostingWords`) print it.
- **Old screens are read again.** A screen kept before this had no figure, so
  `G.hostingCurrent` makes it not fresh; the next Run re-screens it.
- **Grid Atlas** (`grid-atlas.html`) asks the same door once a pin
  (`omega-grid-verdict.js`) and draws the answer in Available Power, the At a
  glance line and the battery checklist's hosting item (`grid-atlas-dd.js
  ckHosting`: a published figure is conditional, never a pass; no feed is
  "Verify", still open). `scripts/tests/tgridatlashosting.js`.
- **Site Finder, no utility feed** (West Virginia): the card reads the nearest
  substation and its voltage from the federal public data Grid Atlas serves, by
  itself, under "Not from the utility … Verify with <utility>". It is never
  hosting capacity. The phone app does not draw this block yet.
- **The record corrected**: the Site Finder is internal to Solela, not a paid
  product (`docs/HOSTING-PJM.md`, the registry's comment).
- Not done: the hosting figure does not change any IRR arithmetic. It rides
  beside the sizing as a flag and a line to verify; the engines size on the
  site's own service and peak, as before.

## Site Finder: the read that never finished, Verify, and AEP's stations (2026-12-10)

Tommy: "i dont see the wv data yet, also if the sites are not confirmd it
should say verify for instance if its not a direct feed from the utility it
needs to let us know".

- **The readings store dropped what it kept.** `listing-circuit.js shard()`
  multiplied in a JavaScript number and lost the hash's low bits, so four of
  a set's sixteen documents took most of its listings and hit the 1,800 cap.
  Ohio never finished (4,832 unread whatever the pass did) and Pennsylvania,
  Tennessee, Virginia and West Virginia, behind it in the walk, were never
  read. Now `Math.imul`; a document is also bounded by bytes (960,000) and
  the count is 1,500. No data moves: an old placement is still read.
- **Verify.** `listing-circuit.js verifyOf` is the ONE rule for "is this a
  direct utility feed": a named feeder resolved at the address, the utility
  certain, one figure, a map under a year old. Otherwise the row carries the
  reasons (`circuit.verify`) and the pill, the bubble, the dot, the card and
  the export say Verify and why. Pins gain `[11]` (to verify) and `[12]`
  (a station's MW).
- **Registry `hosting-sources-2026-12-10.4`: who serves West Virginia.** Black
  Diamond Power's and Hagerstown Light's national polygons are stand-ins
  (`utility-territory.js COARSE`): they named the utility on 360 West
  Virginia listings, Charleston and Martinsburg among them. Weak and last
  now; listings with no figure are asked again. `docs/HOSTING-PJM.md`.
- **Registry `hosting-sources-2026-12-10.3`: `STATIONS`.** AEP's public
  transmission capacity service is read beside an answer with no circuit
  figure, for AEP's companies with no circuit map (West Virginia, Kentucky,
  Kingsport, Appalachian Virginia, I&M's Indiana). Never a circuit, never a
  kW, always Verify. `terms: 'review'`: the item states none.
- Design and what is still unread: `docs/HOSTING-PJM.md` (*Sixth pass*).
- It sits on the entry below (#464, the same day): a listing with NO figure
  reads "Verify with utility"; this adds the mark to a figure that is not a
  confirmed feeder, and corrects that entry's last line: West Virginia was
  empty because it had never been read, not only for want of a map.

## Site Finder: a listing that is not confirmed says Verify (2026-12-10)

Tommy: "if the sites are not confirmd it should say verify for instance if
its not a direct feed from the utility it needs to let us know".

- `clearsky-sitefinder.html`: the pill of a listing whose utility gave no
  circuit figure reads **Verify with utility** (was "No published circuit"),
  with the reason on hover; the dot's tooltip says to verify; the card's
  block is headed "Verified against source" only when the utility's own feed
  confirmed the circuit, else "Verify with the utility: not a direct feed"
  (or "the circuit differs"), with a line naming who to verify with.
- `portals/sitefinder-app/index.html`: the same words on the phone.
- West Virginia has no figure because no West Virginia utility publishes a
  hosting capacity map (the registry's `none` entries, read 2026-12-09); it
  now reads Verify. Nothing is estimated in its place.

## Hosting capacity: BGE, PECO and Dominion are read (2026-12-10)

Tommy: "dont need permission just do lookups use an api feed and re create
the map over ours ... this is public infomration and should b accesible they
are jsut preventing the resale of this data and we are not selling it".

- **Registry `hosting-sources-2026-12-10.2`.** The three maps held back on
  the third pass are read, one point lookup per site: BGE (a grid block's
  generation range, its EV load range, its restricted feeders as a cap), PECO
  (load only, one MVA figure per quad; the major quad only where no minor quad
  is drawn), Dominion (generation only, a RANGE per line, asked without
  geometry, judged at the range's low end). All three are on
  `listing-circuit.js BULK`, so Maryland, Pennsylvania, Virginia and North
  Carolina listings are read by the background pass.
- **Terms: recorded, not resolved.** Each entry stays `terms: 'review'`,
  quotes its governing sentence, and says it was wired on the owner's decision
  with legal sign-off owed. Dominion's wording is wider than "no resale"
  (authorized users only; no distribution of results). None of their figures
  is in this public repository.
- **New registry words**: `attrsOnly`, `fold`, `cell`, `draw`,
  `fallbackOn: ['empty']`.
- **A feeder-less reading has its own ledger key** (`bge:<block>`,
  `peco:<quad>`, `dominion:@lat,lng`); before, every id-less reading of a
  utility shared `utility:`. A kept reading carries `circuit.name` and
  `circuit.band`.
- **The card** names the block, quad or line in place of a feeder, says a
  published range as a range (`natRangeHtml`), says "kW of load capacity" for
  a load-only figure, and reads a range that starts at zero as "Under N kW",
  never "No capacity".
- **The picture**: BGE's blocks and PECO's quads are drawn on the grid that
  suits the view; Dominion's lines cannot be asked for by view and are named
  in the legend, not drawn (`hosting-layer.js undrawn`).
- `docs/HOSTING-PJM.md`, *Fifth pass*.

## Hosting capacity: every figure set beside ComEd's (2026-12-10)

Tommy: "verify specifically that these numbers for hosing capacity are
correct it needs to be apples to apples on how we are doing it in comEd
verses what we are showing in the other states".

- **Checked live**, each allowlisted utility at its test point against the
  raw attributes its map returned, and 14 New Jersey listings that read 0 kW:
  the figures are the utilities'. The table of what each battery figure is
  (its own, the smaller of two sides, or generation only) is in
  `docs/HOSTING-PJM.md`, *Fourth pass*.
- **Registry `hosting-sources-2026-12-10.1`.** Pending generation comes off
  the generation side of a battery figure taken as the smaller of two sides
  (Pepco, Delmarva, ACE; it came off the smaller side and understated every
  load-limited circuit). `REREAD` has the Site Finder ask those three
  utilities' kept figures again (`listing-circuit.js due()`); the new version
  empties `hosting_cache` and re-walks every set.
- **I&M in Michigan.** The national territory maps leave it out of Michigan,
  so its map was never asked there: `utility-territory.js GAPS`. Outside
  Michigan it is not asked and says why (`mapped`, `unmappedNote`; the door's
  `unmapped()`). Wyandotte's stand-in polygon (it covers Detroit) is `COARSE`.
- **The card says which side a figure is** (`natSide`, `natSideHtml` in
  `clearsky-sitefinder.html`; `scripts/tests/tsitefinderside.js` cuts them
  out of the page): generation only, no load capacity, or the two sides by
  name. The hold warning names the record's own utility; a queue shown and
  not subtracted says so; "The full 0 kW is available." is gone.
- **The Maryland stall did not come back** after #456: the log line shows the
  read lane keeping about 950 listings a minute (Maryland finished at
  15:20Z, 1,755 of 3,375 with a figure). What stopped it before is still not
  known; a set that breaks is now named in the log and skipped.

## Hosting capacity: SMECO switched on; Dominion, PECO and BGE held by their terms (2026-12-09)

Tommy, told that SMECO was proven by point and left off pending his word:
"Yes, switch SMECO on".

- **Registry `hosting-sources-2026-12-09.4`.** The hosting scout's third pass
  (`.3`) read the four published PJM maps that were not wired. Dominion's
  disclaimer (authorized users only; no copying, publishing or distributing
  its results), PECO's and BGE's terms (not to be reproduced or used in any
  other medium) each bar a reading, so none is wired and each carries
  `cache: false`. SMECO's states no bar; `.4` marks it `verified` and puts it
  on `BULK` in `api/_lib/listing-circuit.js` in the same change, because a
  wired Maryland utility off that list takes Maryland out of the background
  pass. Its figure is solar (generation) only, from its October 2024 map,
  and every reading says so. `terms: 'review'` stays.
- **An answer with no figure is asked again when the registry changes.**
  1,071 Maryland listings had been told an hour earlier that their utility
  published nothing here, kept for thirty days. A reading now carries the
  registry it was taken under (`hs`); in a state where maps are wired, a
  no-figure answer from an older registry is due, and `signature()` carries
  the registry so a finished set is walked again.
- **The readings store holds 28,800 a set** (16 documents, was 8 for
  14,400): Ohio is 15,160 listings and would have dropped its oldest
  readings and asked for them again for ever. A reading kept under the old
  count stays where it is; `load` reads every document and the newer copy
  wins (the fiber and water store joins the two parts).
- **A document of readings stays inside Firestore's index limit.** A reading
  is kept as `{ at, j: its JSON }` (`listing-circuit.js pack`/`unpack`): two
  indexed leaves, not twenty-six. Firestore indexes every leaf of a map and
  allows a document 40,000 index entries, so a document of whole readings
  was full near 770 of them; Ohio is 948 a document. Whole readings kept
  before are still read.
- **A no-figure answer naming BGE, PECO or Dominion is kept.** `cache: false`
  bars keeping what a utility's map said; an answer that only names a utility
  whose map is not wired took nothing from it. Without this every listing
  they serve would have read "not read yet" for ever (`storable`).
- **The background read says what it did, and one broken set no longer holds
  the rest.** On the live site Maryland's read kept nothing for two hours
  after #455 (still 1,960 of 3,375 at 20:48 UTC) while Indiana and Kentucky
  finished, each listing read fine when opened, and Vercel's log held
  nothing: the worker answered 200 and logged no line. Now each tick logs
  one line (`[catalogue read]`: the sets walked, asked and kept, and `why`
  for every failure, with no listing data); a set whose read throws is named
  (`broke`) and skipped; an answer the reading cannot be made of fails alone.
  **The cause of Maryland's stall is not yet known**; the first log lines
  after deploy are how it is found.
- `docs/HOSTING-PJM.md` (third pass) has the terms verbatim and the live
  readings.

## Site Finder: the rest of PJM works as ComEd territory does (2026-12-09)

Tommy, over an Angola, Indiana listing reading "Circuit not read yet" beside a
list that said "Search failed": "please get the utility capacity information
into the map or the hosting so this tool works just like it does in comed
territoy for the rest of the pjm", and "all of pjm should have that hosting
capacity map information so that the energy cards are active and accurate".

- **The capacity read has its own lane** (`api/logic-worker.js`
  `?catalogue=read`, a third schedule, every minute, its own lease
  `worker_leases/catalogue-read`; `api/site-catalog.js runNextPass(…, 'read')`).
  Sharing one turn a minute with ComEd, names and parcels it read about 66
  listings a minute. It now runs every minute, eight listings at a time for
  44 s. ComEd, the utility's name, and places and parcels keep the rotation
  (`?catalogue=1`), ComEd first on three ticks in six. The lanes never write
  the same thing: the read lane writes its readings and its own marks on the
  manifest (a merge), the rotation writes the rows.
- **Every PJM state is read** (`listing-circuit.js bulkStates`): a state where
  no utility's map is wired (Pennsylvania, Virginia, West Virginia, Kentucky,
  Tennessee) is now walked too. The door reads no utility's map there; it
  names who serves the point off the public territory layers and says that
  utility publishes nothing, so the dot and the card say that instead of "not
  read yet" until somebody opens it. A state with a wired utility that is not
  on `BULK` stays out, so wiring a new utility takes its state out of the
  background pass until the owner puts that utility on the list.
- **The list outside ComEd is the workspace's listings in view**
  (`clearsky-sitefinder.html listingsInView`): the parcel search is ComEd's
  and Cook County's, and anywhere else it answered "Search failed … No
  industrial parcels or listings in this view" over a map of dots. The list
  now asks the sets whose dots are in the view for their listings inside the
  bounds, most capacity left first (the server's existing `bbox` and
  `sort: 'capacity'`; four sets and a hundred listings a set at most), each
  with its stored reading laid on, so the cards, the score and the hosting
  filter work as on a ComEd parcel. The header says what the list is and when
  there are more than it shows.
- **Why Maryland stopped at 1,950 of 3,375, and Ohio never started** (found on
  the live site the same hour). Every server write of a set's rows replaced
  its manifest, and with it the read's `readsDone` mark, so while ComEd's
  pass was writing the two Illinois sets the read walked them again every
  tick and never reached the next set. And Ohio, Michigan, North Carolina
  and Indiana had been marked "nothing to read" an hour before their
  utilities joined the list, so they would have waited thirty days.
  `site-catalog.js publish` now carries the read's marks through a server
  pass (a staff import carries nothing); a mark says which states it was
  read for (`readsFor`, `listing-circuit.js signature()`), and a set marked
  for other states is walked again; a parcel pass that moved a pin sends the
  read back for it; and a set whose maps answer nothing at all no longer
  holds the sets after it.
- Not here: wiring Dominion, PECO and SMECO (bands, not figures) is the hosting
  scout's draft PR; BGE's terms still bar it.
- Held by `tests/listing-circuit.test.js` and `scripts/test-sitefinder-ui.js`.

## Site Finder: Ohio, Michigan and North Carolina in the background, and an Illinois listing asks on open (2026-12-09)

Tommy, told that Ohio, Michigan and North Carolina were read only when a card
opened (none of those maps states a rule on automated reads, each is
`terms: 'review'` in the registry, Duke's website terms forbid robots): "add
it all, and also match the circuits this is a site in illinois and its not
showing the circuit read its on a circuit it should be on here" (1015 E State
Parkway, Schaumburg: "No circuit is attributed to this site yet ... Zoom to
14+ ... or search the address").

- `api/_lib/listing-circuit.js BULK` now carries Ohio's six utilities,
  Michigan's three and North Carolina's two. I&M's entry covers Michigan and
  Indiana, so Indiana's listings are asked too and read "no published
  circuit" (I&M maps Michigan only). The registry's `terms: 'review'` on each
  entry is unchanged: the owner's decision is recorded beside the list, the
  legal review is still owed.
- `clearsky-sitefinder.html unreadListing(r)`: a listing with a real address
  and no circuit asks the server's `circuit` action when its card opens,
  inside ComEd as well. The door reads ComEd through ComEd's own service and
  keys the circuit as ComEd's pass does; the listing keeps the answer, and
  the pill, the card and the dot follow it. Checked live at the Schaumburg
  address: ComEd E5323, substation S0549, 283 kW published, all of it queued.
- Held by `tests/listing-circuit.test.js` and `scripts/test-sitefinder-ui.js`.

## Site Finder: the worker reads capacity first, every minute (2026-12-09)

Tommy: "we need the hosting capacity information from the utilities in the
tool please asap". Thirty minutes after #450 went live nothing had been read
in the background: not one listing outside Illinois, and none of the 13,363
Voltus Illinois listings.

- **Why.** `api/logic-worker.js` ran the four catalogue passes as ONE chain,
  places and parcels first. A parcel is asked for every placed listing, so
  with fourteen state sets loaded (86,000 listings) every tick went to
  parcels and no capacity would be read for weeks. The capacity read also
  waited for ComEd's pass to mark each set (`circuitsDone`), which put every
  other state behind Illinois.
- **Now** (`api/site-catalog.js runNextPass`, `passOrder`): each tick has a
  first choice, in a rotation of six: the other utilities' maps, ComEd, the
  other utilities' maps, ComEd, the utility's name, places and parcels. A
  pass with nothing to do gives its turn to the next in its order, so nothing
  waits on anything and nothing starves. Still one pass a tick.
- `toRead` no longer waits for `circuitsDone` (`due()` already leaves out a
  listing ComEd answered, and Illinois is not a state this pass reads). The
  read and ComEd passes mark a set with nothing for them and move on in the
  SAME call; a call that only marked empty sets gives up its turn.
- **Every minute.** A second cron, `/api/logic-worker?catalogue=1`, runs the
  catalogue's pass alone (no order, no billing: their five-minute cadence is
  unchanged) and stands down on the minutes the five-minute tick runs. A
  lease (`worker_leases/catalogue`, Admin SDK only: no rule opens it, so it
  is closed) keeps two passes from working at once; it is given back when a
  pass ends and lapses by itself after 58 s. The read pass asks four listings
  at a time for 36 s.
- **Water** (`api/_lib/site-water.js`): on the live site USGS answered the
  same waterway question in 0.3 s or in 22 s, and FEMA dropped a request
  once. Each service is now asked again on a timeout, a dropped request or
  an error body: 5 s, 6 s, 8 s, three asks at most.
- The card's waiting text for a listing outside ComEd says the utility is
  being read now (it read as if nothing was happening).
- Not changed: which utilities the background pass may read
  (`listing-circuit.js BULK`). Ohio, Michigan and North Carolina are read
  when a card opens.
- Held by `tests/listing-circuit.test.js`.

## Site Finder: fiber and water on the property card (2026-12-09)

Tommy: "i also want you to build an API integration from the system that
pulls fiber details from grid atlas, and water details, so we can see that
detail in the property card".

- `api/site-catalog.js` `action: 'context'`, `part: 'fiber' | 'water'`, for a
  listing (`{id, set}`) or a point. The card asks for each part when it
  opens: water answers in a second, fiber in up to forty.
- **Fiber is Grid Atlas's own service**, `api/network-proximity.js`, run
  in-process with the caller's token, so ITS plan gate decides (a workspace
  without Grid Atlas is told so), reduced by the portfolio screen's one
  reader (`grid-screen.js fromNetwork`): carriers reporting fiber at the
  address (FCC), 1 Gbps symmetric, the nearest mapped route, the lateral, the
  nearest carrier hotel, the outlook. `vercel.json` carries that service's
  data files with `api/site-catalog.js`, and the require is a literal (the
  2026-11-09 lesson, `tscreenbundle.js`).
- **Water is `api/_lib/site-water.js`** (new, server only): the supplier from
  EPA's Community Water System service areas (name, PWSID, people and
  connections served, EPA's own record linked), FEMA's flood zone at the
  point, and the nearest open water within 2 km from USGS's hydrography (the
  two layers Grid Atlas draws). A service that did not answer is "not read",
  never "none"; "none" says what it does not mean. No capacity figure exists
  in a public record and none is invented.
- `api/_lib/listing-context.js` keeps each part thirty days beside the
  listing (`sitefinderContext…`, the readings' sharded store made reusable as
  `listing-circuit.js storeOf`, parts merged in the transaction), so the next
  person sees it at once and the metered FCC lookup is not spent twice. A
  part that did not answer is never kept; a bare point keeps nothing; an
  area-centre pin is refused. "Read again" reads again.
- `clearsky-sitefinder.html`: a "Fiber · water" block under Grid Atlas on
  every card with an address pin, in the card's own row form, with Open in
  Grid Atlas at the address. The page judges nothing.
- Not built: fiber and water in the export, on the dots or as filters; a
  background pass (the FCC lookup is metered); sewer or wastewater (no
  national public record); water capacity (the supplier's will-serve).
- Held by `tests/listing-circuit.test.js` and `scripts/test-sitefinder-ui.js`.

## Site Finder: every listing carries its own utility's hosting capacity (2026-12-09)

Tommy, from Solela, over the Voltus sets outside Illinois: "the listings are
great but not without the energy data to create value on that property … the
pin is associated to an address on the map which has the crexi information,
but then also has the information from the utility on that address and the
software needs to take the information and merge it together like it did for
the other sites"; of the blue dots: "that needs to be fixed … to reflect the
real time data"; and of the legend: "for imported listings i want it to say
'PJM Listings'".

- `api/_lib/listing-circuit.js` (new): the national door's answer for one
  listing, kept small (`reading`), in `toolData/{org}/tools/sitefinderReads…`
  (eight shards a set, oldest dropped past 1,800 a shard), and LAID OVER the
  catalogue rows at read time (`overlay`): `feederId`, `sub`, `nameplate`,
  `queue`, `circuit{national:true…}`, `utility{}`: the shape ComEd's pass
  writes, so the pins, the minimum-kW filter, the card and the export need no
  second rule. The catalogue is never republished for a reading (a publish
  rewrites a whole set; two opens would race). Never kept: a map that did not
  answer, a guessed utility, a half-answered read, SDG&E's figures. ComEd's
  own answer on a row always stands, and a reading taken where the pin no
  longer is does not apply.
- `api/site-catalog.js` `action: 'circuit'`: opening a listing outside ComEd
  asks `hosting-capacity._helpers.run` in-process for that ONE point, behind
  the door's own plan gate and the person's own thirty a minute; `{id, set}`
  keeps the answer with the listing, `{lat, lng}` (a searched address, a map
  click) answers and keeps nothing; an area-centre pin is refused (its
  circuit would be somebody else's).
- **The background pass** (`readListings`, the scheduled worker after ComEd's
  pass and before the utility-name pass): the same one-point question for
  each listing not yet read, three at a time, in states whose wired utilities
  are ALL on `LC.BULK` (Pepco, Delmarva, Potomac Edison, PSE&G, JCP&L, ACE,
  Rockland: DC, DE, MD, NJ). A reading stands thirty days; a map that did not
  answer is asked again after a day and is never shown as an answer; six
  misses in a row stop the pass. **This is a decision, not a default**: the
  PJM handoff said "No bulk reads of utility maps. One point lookup per
  question." Tommy then asked for every listing to carry its capacity. The
  pass is point lookups, one listing at a time, about twenty to forty a
  five-minute tick, never a layer harvest; Ameren (whose terms forbid bots),
  ComEd (its own pass), SCE and SDG&E are not on the list, and a utility is
  added to `BULK` only after its `termsNote` is read. Legal sign-off on each
  `termsNote` still stands as the registry says.
- `api/_lib/utility-attribution.js` v2: a listing outside Illinois is named
  by the territory pass without waiting for ComEd's attempt (it never had
  one), and a set finished under v1 is walked again (`utilitiesLadder`).
- **One form for every utility** (Tommy, the same day: "i want all the
  utility details to be uniform to how comed did it so if you have to
  translate that please do but this tool must be consistent and easy to
  use"). The server translates a utility's figures into the field names
  ComEd publishes (`listing-circuit.js comedShape` → the row's `published`:
  FEEDER, SS_N, BESS_HC, PV_HC_kW, EV_HC_kW, Feeder_Q, BUFF_DIST; a side the
  utility does not publish is left out, never zero), and
  `clearsky-sitefinder.html` draws it with the blocks a ComEd card is drawn
  by: "Verified against source" ("Circuit F12 confirmed by Pepco,
  address-resolved"), the Circuit block, "Pepco's published record", the
  report card's Battery / Solar / Large load rows, "Pepco queue on this
  feeder", Queue refreshed, Buffer distance, "Open the Pepco map here". One
  helper names the utility (`utilityName`), one names the circuit as its
  utility does (`circuitName`; `feederId` stays the ledger's key). Nothing on
  such a card speaks of ComEd; who may serve the point is listed only where
  no circuit is published.
  The legend's name for listings is the workspace's (`action: 'label'`, an
  owner or administrator; `listingsLabel` on the sets document), never a
  tenant's word in core.
- Found while checking live: PSE&G's generation service now answers "Token
  Required", so its points read half-answered and are not kept until the
  registry is corrected (the hosting scout's second pass has it).
- Capacity is read only where a utility's map is wired. Ohio, Pennsylvania,
  Virginia, West Virginia, Indiana, Kentucky, Michigan, North Carolina and
  Tennessee listings get the utility's NAME now and a figure when the
  registry gains their maps.
- Held by `tests/listing-circuit.test.js` (in `test:sitecatalog`) and
  `scripts/test-sitefinder-ui.js`.

## Site Finder: the map draws every listing set (2026-12-09)

Tommy, from Solela, after the 14 Voltus Battery Network sets were imported
and only Illinois dots showed: "i want the map to show everything … the map
should show every listing as we go to those areas … a pin on the map that we
can click on … the crexi listing tab is just a way to filter".

- `clearsky-sitefinder.html`: the map's listing dots are no longer the one
  set the listings tab is on. `mapSet` is `'*'` (every set the workspace
  holds: its own listings and each named set) unless the legend's new picker
  (`#legendSet`, under Imported listings, in every view with a map) narrows
  it to one. Each set's pins are asked for separately, four at a time
  (`askListingPins` / `pumpListingPins`), kept per set and composed into one
  layer (`composeListingPins`): a listing held in two sets (the workspace's
  Illinois catalogue and the network's Illinois set) is drawn once, and each
  dot remembers its set, so `openListing` asks the set that holds it (it
  asked the first catalogue, and a dot from a state's set "could not be
  opened"). Choosing a set in either picker moves the map to that set's
  listings (the middle 96% of its pins); the tab's picker never hides a dot.
  76,941 dots draw in about 0.4 s on the canvas pane and pan in about 0.1 s.
- `api/site-catalog.js`: the pins answer (`pinsAnswer`) names the workspace's
  listing sets, which is how the map learns them without the listings tab
  being opened; a workspace whose listings are all in sets gets an empty
  answer with the sets named, never a 404.
- Tests: `tests/site-catalog.test.js` (the pins answer), and
  `scripts/test-sitefinder-ui.js` (five dots from two sets, the legend
  picker narrowing and moving the map, an Ohio dot asked of the Ohio set).
- Not here: a hosting-capacity layer, circuit reads and parcels outside
  ComEd. Outside Illinois a dot is the listing's own position and reads
  "Circuit not read yet".

## PJM hosting capacity, second pass: PSE&G re-wired, and eight more states (2026-12-09)

`api/_lib/hosting-sources.js` is `hosting-sources-2026-12-09.2` (cached
rows re-read): `STATES` and `PJM_STATES` gain OH, VA, WV, IN, KY, MI, NC and
TN, with 63 entries under `PJM_VERIFIED_AT`. `docs/HOSTING-PJM.md` has the
dated table of every utility checked and the point read that proves it.

- **PSE&G re-wired.** `NM_HCM_ServicePoints` now asks for a token; PSE&G
  republished on 2026-11-30 as `NM_HCM_GenerationCapacity` and
  `NM_HCM_LOAD_EVCapacity` (both kW, service points, no circuit or station
  named). Readers, fields, units, test point (New Brunswick) and fixtures
  follow; the queue stays netted.
- **PHI restrictions moved.** ACE and Delmarva join
  `PHI_Restrictions_10_23_26`, the service PHI's own restrictions map reads;
  the June service stays with the June stand-in (`ACE_CAP_JUNE`).
- **Verified, new:** Ohio Edison, The Illuminating Company and Toledo Edison
  (FirstEnergy's Ohio grid: battery, generation and load, each from its own
  map), AEP Ohio and Indiana Michigan Power in Michigan (AEP's grid,
  filtered by state), Duke Energy Ohio, AES Ohio, Consumers Energy, DTE
  Electric, Duke Energy Carolinas and Duke Energy Progress.
- **Candidate:** Dominion (bands on state-wide lines, and an EV-only load
  map). BGE stays a candidate and its terms are corrected: its Terms of Use
  forbid reuse in another medium.
- **None:** Appalachian Power, Mon Power, Wheeling Power, Kentucky Power,
  Kingsport Power, Duke Energy Indiana and Kentucky, AES Indiana, NIPSCO,
  CenterPoint Indiana, LG&E and KU (a transmission bus map only), TVA's
  local power companies, and each state's co-op and municipal groups.
- One EIA id in two states is ONE entry naming both (I&M IN+MI, Dominion
  VA+NC, Appalachian VA+WV, KU KY+VA); where the map covers one of them,
  the other finds no cell and the note says so. Potomac Edison stays
  `states: ['MD']` (the Site Finder's background pass reads a state where
  every wired utility is on its allowlist, and West Virginia is not mapped);
  West Virginia's row is `potomac-edison-wv`.
- New reader shapes, all small: `cellRange` (a cell's lowest and highest
  figure as a band), `aepDate`, a JSON parse of Consumers' per-feeder column
  for the feeder's name only, `coopsOf` / `munisOf`.
- Tests: `thostingsources.js` accepts the PJM date for `pseg` and `ace`,
  maps "co-ops" per state, expects Felton in `['NJ', 'DE', 'MD', 'VA']` and
  Chicago in `['IL', 'MI']` (Michigan's rectangle reaches the Upper
  Peninsula), and holds recorded rows and door runs for every new source.
- Not here: the verdict engine, the door, the cache rules and
  `utility-territory.js` are untouched. Dominion and BGE need a band or
  block reader and their terms cleared first.

## PJM hosting capacity, first pass: Delaware, DC, Maryland, Pennsylvania (2026-12-09)

`api/_lib/hosting-sources.js` gains DE, DC, MD and PA: a `STATE_BOX` each,
then `STATES`, and 22 entries under their own date, `PJM_VERIFIED_AT`
(`2026-12-09`, exported with `PJM_STATES`; `thostingsources.js` accepts
it only for an entry in those states). Every layer, field and test point
was read live that day; `docs/HOSTING-PJM.md` is the record.

- **Verified:** Pepco (PHI layers 0–1) and Delmarva (2–3) are ACE's data
  and reader (`readAceGen`, the PHI web map's `resolve`, the June
  publication as the stale stand-in, EV load). Delmarva joins PHI's DER
  restriction as a required layer; Pepco has none, because PHI's
  restriction service carries no Pepco feeder, and its note says so.
  Potomac Edison's Maryland side reads FirstEnergy's
  `Hosting_Capacity_MD_WFL1` layer 1 (`readPeMd`: feeder grid, MW, the
  limiting factor, queue subtracted; generation only).
- **Candidate:** BGE (grid-block min/max, no feeder), PECO (a load map in
  MVA bands), SMECO (2024 MW bands), Choptank (a restriction map).
- **None:** Delaware Electric Co-op (a tier map with no figure), PPL,
  Duquesne, Met-Ed, Penelec, Penn Power, West Penn, UGI, Citizens',
  Wellsborough, and the DE/MD/PA municipal and co-op groups.
  `pjm(none(...))` stamps each with the PJM date.
- Tests: Felton now sits in `['NJ', 'DE', 'MD']` and the door names
  Delaware Electric Co-op by its own entry (it was "not wired"); door
  tests at Rockville, Wilmington (a 0 kW restriction reads 0) and
  Frederick. The existing 99 entries are unchanged.
- Not here: Ohio, Virginia, West Virginia (second pass); BGE and PECO
  readers; moving ACE and Delmarva to the newer `PHI_Restrictions_10_23_26`.

## Site Finder: listing sets, the Voltus Battery Network picker (2026-12-08)

Tommy, from Solela: "the same lists for each state in the PJM territory that
we can put to site finder and have a filter for VOLTUS BATTERY NETWORK which
will basically be these crexi sites". A workspace's catalogue was ONE
snapshot of at most 20,000 rows, read whole by every request; the PJM
footprint is 66,000 listings across 13 states and DC. So a workspace now
holds LISTING SETS beside its first catalogue:

- A prepared file names its set in its own manifest (`set`, a slug; `label`;
  `network`). No `set` is the workspace's first catalogue, exactly as before.
  `api/_lib/site-catalog.js` `setOf` / `docId` / `carry`: a set's manifest is
  `sitefinderCatalog__<set>`, its pages `sitefinderCatalog__<set>_<version>_<i>`,
  each set its own 20,000 rows; `sitefinderCatalogSets` lists a workspace's
  sets for the picker and the worker.
- `api/site-catalog.js` takes `set` on every action (search, pins, export,
  import and append, details, geocode, circuits, utilities), caches per set,
  and returns `sets` with a search. An import lands in the set the FILE names;
  a request may repeat it, never contradict it. The scheduled worker walks
  each workspace's first catalogue and then its sets (`eachCatalogue`).
- A row may carry the position its own listing publishes: `geocode.source`
  `Crexi listing`, status `matched`. It is counted apart (`listingPins`), the
  panel says "sit at the position their listing gives" and the export says
  "listing position", never Census.
- ComEd's map is asked only about a listing in Illinois
  (`circuit-attribution.js inState`); a set in another state is finished in
  one worker tick, unmarked, and the utility-naming pass has nothing to do
  there. Naming the utility for a whole state is a bulk pass that is NOT
  built; a rep reads one site through the hosting-capacity door.
- `clearsky-sitefinder.html`: a **Listing set** picker on the Crexi listings
  panel, grouped by network; the list, the map's listing dots, the export and
  the staff controls follow it. The import takes several files at once and
  sends a large file a part at a time (about 3 MB each; the first part
  imports, the rest append), so one file a state is one import.

Not built: one search across every set of a network; utility names and
hosting capacity for sets outside Illinois; removing a set; cleaning the
page documents of superseded versions (as before).
Held by `tests/site-catalog.test.js` (a set beside the first catalogue, the
picker's list, the worker, the listing position) and
`scripts/test-sitefinder-ui.js` (the picker, a set's own list and coverage).

## Who serves this point, on all three surfaces (2026-10-20)

Prime's Circuit step lists who may serve a point and what each utility
publishes (below). Site Map's Grid panel and Site Plan's Grid Atlas layer
still listed names only, and only when the territory was not confident.
The list's rule and its words moved out of `omega-prime.html` into the one
client: `omega-grid-verdict.js` `whoServes(res)` returns:

- the heading;
- each strong candidate: its name (" — the one read here" when more than
  one is mapped), why the maps name it, what its utility publishes and the
  route it offers instead, and its own pages, https only. The read
  utility's page and route are never given twice;
- the bill line;
- the candidates that cannot be the point's, in a fold with their reasons.

Prime's `candidatesBlock`, the panel's `candidates()` and the layer's
`whoLines()` each draw it in their own markup, so the words and the order
are the same on all three. Prime's output is byte for byte what it was. No
page carries a word of the list. Site Plan's card painter learned a bold
name and a fold, and a link's last word stays beside its ↗. Held by
`tgridverdict.js` and `tgridlayer.js` (downtown Mesa, the city's map down,
Springfield, every coverage case, each against Prime's own
`candidatesBlock` cut out of the page) and by `render-grid-panel.js`
(both editors, on a desktop and a 390 px phone).

## Arizona, utility by utility, and the City of Mesa's own map (2026-10-20)

Tommy's 29 W Main St, Mesa read "outside ComEd's territory" on production
(the ComEd-only Circuit step #354 replaced). The national door named the
City of Mesa beside SRP and APS and could never be sure. Now:

- Arizona is checked utility by utility from primary sources
  (`docs/HOSTING-ARIZONA.md`). No Arizona utility publishes distribution
  hosting capacity, so nothing new is read as a figure. Each registry entry
  says so plainly, names the `route` its utility offers instead (an ACC
  Pre-Application Report under R14-2-2616, SRP's own Screen A, Mesa's
  interconnection application) and links its own pages and, where it has
  one, its own address lookup (`check`).
- `utility-territory.js` `SERVICE_AREAS` asks a utility's OWN service-area
  map where its terms allow a point lookup. Today that is the City of
  Mesa's, from the city's GIS, asked with its polygon. 40 m or more inside
  names the City of Mesa with confidence; on the edge it is a candidate;
  outside, its stand-in is weak and SRP's caution names APS's islands
  alone. SRP's and APS's own boundary layers are licensed to their own apps
  and are never asked.
- The door's candidates each carry what their utility publishes
  (`HS.publication`). Prime's Circuit step lists them, "Who serves this
  point", wherever no figure is read, and folds the polygons that are not
  the point's utility away with the reason. Its panel now ends above the
  floating guide, so Next is never under it.

Site Map's Grid panel and Site Plan's layer draw the same door: downtown
Mesa now reads the City of Mesa with confidence there too. Their tests keep
a "city's map down" case for the many-utilities rendering.

## Site Map's Grid panel on the national door (2026-10-17)

Tommy: "it should not just run comed information if its outside of comed it
needs to look via api for the utility details." Prime already asked the
national door; Site Map's Grid panel still asked `OmegaComEdLayers`, so a
site outside ComEd read "no map" in the editor and its real utility in
Prime. Now `omega-grid-panel.js` `circuit()` asks `GV.hosting` (`POST
/api/hosting-capacity`) with the site point, the Guided Build's unit and the
Grid Atlas service's nearest substation, and draws every coverage case the
way Prime's circuit step does: the utility's name, every candidate when the
territory is not confident (downtown Mesa: the City of Mesa beside Salt
River Project and APS), where the power comes from, the provenance with the
door's request log, and the utility's own map. The queue and side words
follow the answer (`queueNetted`, `basis`, a null `queuedKw`); ComEd keeps
its sentence byte for byte. `S.grid` is written through `GV.fromHosting`,
the record Prime writes. The coverage words are in the client
(`OmegaGridVerdict.COVERAGE`, Prime's words; `tgridverdict.js` holds
Prime's own copy to them). Gone with the probe: the panel's circuit picker
(the door judges the nearest circuit with a published figure and the panel
lists the others) and `omega-comed-layers.js` from `editor.html` (nothing
else there used it). The client keeps `circuitBody()`, `ask()` and
`fields()` for a page that still reads ComEd's probe itself. A
door that does not answer is said and records nothing. Held by
`scripts/tests/tgridverdict.js` (the real panel, client and door's `run()`
on a fake network) and `scripts/render-grid-panel.js` (in `check:pages`:
the real editor's Grid Check at ComEd and Mesa, and on a 390 px phone).

Site Plan's Grid Atlas layer (`omega-editor-v2-grid.js`, from main's Site
Plan trial) followed in the same PR. It routed in the browser: ComEd's probe
inside ComEd, nothing for the rest of Illinois, and for any other state a
`POST /api/hosting-capacity` expecting a `{covered, empty, circuit, say}`
answer no endpoint gave; on #354's door it would have read every non-ComEd
site as "No open hosting layer". Now it is one `GV.hosting` with the
drawing's point, battery and feeding substation, its card's lines are drawn
from the answer (utility and coverage, candidates, the circuit with the
queue words the answer calls for, the server's note, where the power comes
from, the utility's own map as an https link the card renderer now draws),
its own token path and `omega-comed-layers.js` are gone from Site Plan, and
the client keeps `circuitSourceLine`/`hostingSourceLine`, `circuitBody`,
`ask` and `fields` for Prime v2 (#346). `scripts/tests/tgridlayer.js` runs
it on the real door (ComEd, Mesa, Springfield IL, a failed door);
`teditorv2auth.js` holds the one token path; `render-grid-panel.js` covers
it in Chromium.

## Omega Prime → Omega Teleios (2026-10-17)

Tommy: Prime must print a quote, use Clean Cell's units (FENECON out), carry
what was drawn into Site Map exactly, be saved and resumable, send a tracked
proposal in the tenant's own name, and on approval hand the order to the
workspace's own Omega Logic, ending at Omega Teleios; outside ComEd the
circuit step must read the real utility. What changed, and where it lives:
- **Site Map, exactly as drawn.** `omega-prime-handoff.js` no longer opens
  the Guided Build. On `omega:project-rendered` (dispatched as `doRender`'s
  last line, after `_loadReady`/`_watchRecord`) it builds `prime.layout` (v2;
  a v1 sketch is upgraded with `OmegaPrimeProject.upgrade`) with the editor's
  own functions: a zonebox for the BESS area, `_evAdd` evgear
  bess/xfmr/disco/service at Prime's centres (`_geoLat/_geoLng`) and true
  footprints (minW/minH 4), `autoWireConduit` RMC-AC pad legs and the PVC-UG
  service run trenched on Prime's L, all one `omegaHistBatch`, marked
  `fromPrime`/`primeRole`, then `saveProject()`. Four editor hooks:
  `_loadProject` keeps `S.prime` (read only) and resets `S.primeBuild`;
  `saveProject`'s update branch writes only `prime.builtAt`/`prime.builtHash`;
  `_ppCollectFleet` carries `catalogKey`/`mfr` (the R60 prices at its catalog
  price, not $85/kWh; a Guided Build element keeps its old keying);
  `omega-prime-project.js` loads before the handoff. The Guided Build is the
  fallback only (`from=prime`, nothing placed). `OmegaPrimeHandoff.rebuild()`
  draws again into an emptied drawing. `scripts/tests/tprimetransfer.js`.
- **One unit rule**: `OmegaPrimeProject.unitFor` (the list's entry by key, the
  snapshot Prime saved, a shipped constant by key — `PP.R60`, `PP.XXL` — then
  the battery entry) is what Prime, the quote server and the handoff resolve
  a record's unit through, so a v1 sketch upgrades to the same layout in all
  three. A unit at its maker's reference size is a block marked
  `primeFootprint:'reference'`; one with no size at all is a 2 ft marker
  (`primeFootprint:'none'`, `primeMarkFt`; `_elFootprintFt` sizes it).
  `#omega-prime-nav` in `#portal-nav` carries the Omega Prime link, the
  proposal's status and **Rebuild from Omega Prime** (an empty or partial
  drawing, or Prime's layout changed since the build).
  Pre-existing, not changed here: the unified anchor engine replaces
  `_geoReprojectAll`, so `omegaRescaleElements` never runs on a map move and
  placed gear keeps its build-zoom pixel size when the rep zooms out.
- **Prime no longer loads `omega-comed-layers.js`**: its circuit is the
  national `/api/hosting-capacity`. The editor's Grid panel followed it onto
  the door (below); the Site Finder still uses the ComEd module.
- Still different engines: Prime's Run is `/api/price-site`; Site Map's Run
  is `editor-cost`. The proposal is priced by the former, from Prime's layout.

## Omega Prime sets up the real project (2026-10-16)

Tommy: "it does the set up and system like the artifact sandbox". Omega
Prime (`omega-prime.html`, from #327) screened a site and drew a sketch that
was lost at "Open in Site Map" (`/editor?addr=` only), judged the circuit
in the page with its own thresholds, and named one unit. Now: the unit list
is the tenant's own products then the XXL; the verdict is `/api/grid-verdict`
through the new shared client `omega-grid-verdict.js` (the Grid panel moved
onto it, so the two never answer twice); a Load step reads the rate book for
the ZIP and the bill's peaks; moving into design creates the project
(`omega-prime-project.js`) and the sketch and Run update it as `prime.*`,
never a drawing key; Site Map opens it with `?from=prime`
(`omega-prime-handoff.js`: the unit filled from the editor's own catalog,
the Guided Build opened, no forged elements). Held by
`scripts/tests/tomegaprime.js` and `scripts/render-omega-prime.js`.

## Equipment keeps its true footprint through a zoom (2026-10-17)

Found by the Omega Prime transfer (clearskyenergy/omega-core#354; Tommy, of
the transfer: "it all needs to match"): a drawing built at true footprints
matched at the zoom it was built at and drifted as soon as the rep zoomed.
`omegaRescaleElements` (ELEMENT ZOOM SCALING), which redraws equipment from
its footprint in feet, was a wrapper on `window._geoReprojectAll`, and the
unified anchor engine's `standDown()` replaces that whole chain at boot, so
it never ran (0 calls in Chromium). A second scaler, OmegaGeo (EAGER
GEO-ANCHORING), sized gear instead, from a ground size it read off the
PIXELS: a unit held at its 28 px floor read back as a 10 ft transformer, and
when the first map move after placing was a zoom it divided the old zoom's
pixels by the new scale (a 500 kWh BESS stamped 20.4 ft, drawn 112 px at
zoom 21 where its 8 ft is 44), every unit on a 22 px floor, so Prime's gear
5 ft apart overlapped zoomed out. Now:
- the anchor engine's `run()` sizes equipment itself, after every element
  is on its anchor, through `omegaRescaleElementsOnce` (once per animation
  frame; a document that is not painting, at most every 250 ms), and the
  wrapper `standDown` discarded is gone: one caller, one place;
- the floor a unit keeps at every zoom is the one it was placed with, in
  `omegaRescaleElements`: `el.minW/minH` (`_evAdd`'s 28 x 20 / 14 x 12,
  Omega Prime's 4 px), else Insert's drop floor (`OmegaInsert.floorPx`,
  22 x 10, now one constant in that module), else 10 x 8;
- OmegaGeo leaves equipment with a footprint (`omegaElementFootprint`, the
  one rule) to the rescale, in `stampSizes` / `rescale` / `syncDom`, and
  stamps its footprint as its ground size (`_geoWFt`, read by the takeoff
  and the GeoJSON export); it still sizes what has no footprint;
- a size set by hand is recorded in feet, or the reconnected rescale would
  put the old size back on the next pass: a width typed in the properties
  panel (`uP('w')`, as the drag-resize path already did), a DCFC unit typed
  in feet (`OmegaDCFC.setUnitFt`, which kept it only in `evFtL/evFtW`, now
  also read first by `_elFootprintFt` for projects saved before), a unit
  scaled in the 3D site view (`applyModelEdit`), and a battery the
  multi-piece Solar + Storage build sizes to its rating (it kept `_evAdd`'s
  unrated 10 x 5 ft); a selected unit keeps its outline when it is redrawn.
Held by `scripts/render-element-zoom.js` (in `check:pages`; the real editor
in Chromium on a new Maps double, `scripts/_lib/gmaps-double.js`: guided-
build, Prime and Insert gear through zooms 17–22, every box its footprint x
pxPerFt within a pixel or its placement floor, centred on its anchor, the
size moving with the position before the map is idle, never two rescales in
a frame; Prime's 2 ft marker, `primeFootprint: 'none'`, once #354 is in) and
`scripts/tests/telementzoom.js`. Not changed: equipment with no footprint
(a unit saved before `_evAdd` recorded one, a BESS assembly, a text note)
is still OmegaGeo's, whose stamp has the same stale-zoom fault.

## Gear with no footprint recorded on it, through a zoom (2026-10-20)

The follow-up #363 left. What carries no footprint of its own is drawn from
the pixels it was placed at, and three things got that wrong:
- **OmegaGeo stamped at the wrong scale.** Its ground size (`_geoWFt`) is
  pixels over a scale, taken 750 ms after an idle, so when the first map
  move after placing something was a zoom it divided the old zoom's pixels
  by the new zoom's scale: a BESS assembly placed at zoom 20 and first moved
  by a zoom-in was recorded at half its size and never grew. OmegaGeo now
  keeps the scale the drawing was last drawn at (`drawnP`, from every idle)
  and, on `zoom_changed`, before anything resizes, stamps what is still
  unstamped at it (`stampAt`, which the settled-view stamp also uses).
- **The anchor engine centred on the wrong height.** `_elAnchorPt` and
  `setAnchor` took `(h||w)`, so a BESS assembly, which carries no `h` and
  draws `0.55 w` deep, was pulled `0.225 w` off its ground point on every
  pass (90 px at 400 px, more at every zoom-in). They use `_elRenderSize`,
  the one definition every stamper uses.
- **Gear that knows its kind but recorded no footprint.** A guided-build unit
  saved before `_evAdd` recorded `lf/wf` (2026-09-16) takes its kind's
  `EV_FOOTPRINT` (a rated battery its rating's, `_bessFootprint`) on `_evAdd`'s
  floors, so it draws as one placed today; never a unit with
  `primeFootprint: 'none'`. An Insert item placed past Insert's `addEl` hook
  (a charger's own bollards) takes `OmegaInsert.footprint`: `_elFootprintFt`
  asked for a global `footprintOf` that never existed. The Level 2 and DCFC
  build bollards record the floor they are placed on (14 / 10 px), so the
  rescale no longer holds them at Insert's 22.
Also, the orphan sweep (`omegaSweepGhosts`) was a one-shot wrapper on
`window._geoReprojectAll` that `standDown()` discarded too; the anchor
engine's `run()` calls it again (`omegaSweepGhostsSoon`, at most every
500 ms; it reads the whole document). Held by `scripts/render-element-zoom.js`
(a BESS assembly placed once OmegaGeo has armed and first moved by a zoom,
a charger and a 2 MWh battery saved without footprints, an Insert charger's
bollard, a Level 2 bollard, an orphan node; 3739 checks; it fails on #363
alone at the assembly's 90 px offset, and without the pre-zoom stamp at 400
where 800 px is due) and `scripts/tests/telementzoom.js`. Not changed:
OmegaGeo still sizes on the map's idle rather than the zoom, and still holds
what it sizes at 22 px; the single-BESS guided build still places an unrated
10 x 5 ft unit whatever the rating.

## Grid Atlas built into Site Map: the Grid panel (2026-10-16)

Tommy, of the FENECON demo flow: "that's how the Grid Atlas should work, and
we should have the Grid Atlas built into the editor" (`docs/GUIDED-SITE-FLOW.md`).
Analyze › **Grid Check** (`rb-grid-panel`, injected beside `rb-gridatlas`,
Omega Grid's in `api/_lib/modules.js` IDS) opens `omega-grid-panel.js`: the
site point and the Guided Build's battery, the nearest substation from the
Grid Atlas SERVICE the pre-screen already calls (no second lookup), the
circuit at the parcel from `omega-comed-layers.js` `probePoint` (the editor
then loaded that module; no copy pasted; since 2026-10-17 the national door,
above), and the verdict from the new
`POST /api/grid-verdict` (`api/_lib/grid-verdict.js`, gated like
`/api/grid-atlas`): the eligibility rules are server-side from the first
line. `S.grid` — set by the pre-screen and never persisted until now — is
in `saveProject()`'s allowlist (lists cut to ten, undefined when absent so a
save never blanks it) and restored on load; the pre-screen keeps the panel's
`substation`/`circuit`/`verdict` when it re-measures the same point. Not
done: drawing `LAYERS` on Site Map's Google basemap, and the Run / RFQ /
Helios intake reading `grid.circuit`. Held by `scripts/tests/tgridverdict.js`.

## Trace Boundary and Fence & Tie are Compute's (2026-10-13)

Tommy, of the Draw tab's Select group: "trace boundary and fence & tie is
in the draw panel but is made for the compute that should be moved". Both
are now Omega Compute commands (`IDS.compute` in `api/_lib/modules.js`) and
sit on the Compute tab's Site and Design groups on every plan: the mover's
`LITE` list (what it sends to Draw) is Move System alone, and the twins the
tab carried while the real buttons lived on Draw ("Draw Site Area",
`rb-compute-trace-boundary`; a second Fence & Tie, `rb-compute-fence-tie`)
are deleted, one address per tool. What follows from the one rule that a
legacy tier gates whole tabs: on Core, Performance and Trial the two are
behind the Compute tab's `compute` gate (the tab reads Opt in), and a
packaged workspace reaches them with Omega Compute. Omega Design's
`legacyGates` are unchanged (`['', 'export.blueprint']`), so Core and
Performance still hold Omega Design in full. Held by `tlegacygates.js`
(the catalog, the plan, no twin) and `render-legacy-gates.js` (per tier:
the pair on Compute, open and in Search tools exactly when the plan opens
Compute; Move System on Draw; Trace Boundary runs by name only on a plan
with Compute, Move System on every plan). The parcel checklist points at
Compute › Trace Boundary.

## Merging origin/main into the NextNRG branch (2026-10-13)

Local main had five commits origin never saw (the editor IP protection and
the server cost engine, the EV price books, the canopy and custom-area
traces, the fence-and-tie pass) and origin had fifty-nine it never saw.
Three things both sides had changed, resolved here: (1) **the Omega-Core
skid price** is origin's $639,000 (#296) and the NextNRG controller is built
in on top of it, $764,000 a skid, every pinned figure moved with it; (2) the
CleanCell R60's **$24,000** rode on the catalog row for a day (#296) and the
cost engine on this side forbids a price in the browser, so it lives in
`api/_lib/editor-cost.js` `CATALOG_PRICES` — where that commit said it would
go; (3) **a traced canopy** was fixed twice for the same complaint: origin
unlocked it (`isPlaced` no longer locks `autoLayout`; `tfieldlock.js`) and
this side made a locked shape select on press (the guard; `tcanopytrace.js`).
Both stand: the pack's own fills stay locked and select on press, a traced
canopy is an ordinary shape. Two files origin added since the notice went on
every shipped file (`site-crm.html`, `omega-cleancell-catalog.js`) carry it
now. The compute-desk work this machine had STAGED but never committed
(`api/compute-desk.js`, `api/_lib/compute-desk.js`, `portals/finance/
compute.html`, `scripts/tests/tcomputedesk.js`, its CLAUDE.md and MERGE.md
entries) is not in this branch: origin has its own Site CRM and Portfolio
history and the two need reconciling by hand. While this branch was open the
same five local commits landed on main as #294 and #297, with the same
merge-time fixes (the R60's price in the server book, the notices); a second
merge of main took their wording and kept every addition of this branch.

## NextNRG Microgrids: their module, their storage, their controller (2026-10-13)

NextNRG's products are in the system as something that can be sold, read off
their Q4 2026 brochure (Tommy: "use their specs … label them as nextnrg
product … the microcontrol … 125k/unit … auto built into the omega core skid
… utility equipment for the draw function … increase the efficiency of energy
on a site by 7%"). `api/_lib/nextnrg.js` is the ONE record (specs, the
$125,000 controller price, the 7% dispatch-uplift rule); the page carries the
specs in its own catalogs and `scripts/tests/tnextnrg.js` holds them to the
record figure by figure. Draw › Power Gen › Solar now draws with NextNRG's
JinkoSolar EAGLE G7B (640 W, 22.0 W/ft² off its own frame, the string sizer's
watts, the 3D pattern, the BOM line; `DER_PV_MODULES`, a Module choice in Solar
Assumptions, the former 550 W rule of thumb kept as a choice). `BESS_CATALOG`
has a NextNRG group of ONLY the blocks the brochure's specification page
names (three Saft Intensium Flex blocks, the Intensium Max 20 HE; no kW the
sheet does not publish; no price) — anything else NextNRG sells enters through
their own product list (Tommy: "the only batteries for NextNRG that should be
showing up as NextNRG is if they've actually manually inputted something or
it's off of that spec sheet"). **NextNRG Solar — Custom** (Draw › Power Gen)
is the same trace as Solar — Custom Area with NextNRG's module chosen first;
every auto-laid array records its module, and one built on a product carries
`product` / `mfr` / `sku`, named on the drawing, both legend keys, the
inventory and the BOM. The NextNRG Microgrid Controller is first in the
Controls group of the long Draw › Utility list (the BOP installer now draws a
row off `UTILITY_CATALOG` first; `mgcAsset` reads the same row), priced on the Run by the server
cost engine (`lines.controller`, `counts.mgc` = utility shapes only), a
Controls line on the BOM, and BUILT INTO every Omega-Core skid (`DC_CATALOG`,
the placed shape, the drawing, the BOM and spec-sheet rows, `PRODUCT.controller`):
the skid's system cost is $639,000 + $125,000 = $764,000 with a breakdown, which
the outlay, the FMV band and the compute cash flow's skid basis follow
(`tomegacore.js` pins moved). The uplift is applied ONCE by the one dispatch
(`vpp-sim.js simulate()`, `input.controller`) to the dispatch-decided bill
streams only — never PJM, a programme rate or an incentive — each stream saying
so, the result carrying a `controller` summary with the brochure's own caveat
("modelled rather than measured, not a performance guarantee"); `/api/value-stack`
passes the flag in and the summary out; the editor's Value Stack panel sends it
when a controller is on the host's drawing and shows the summary. For the RFQ,
`tenants/nextnrg/tenant.json` carries `brands: ["nextnrg"]` and the seed copies
it (a deploy step: seed, or type it on the account page). No price in a browser.
Design and the not-built list: `docs/NEXTNRG-MICROGRID.md`.

**A click on a BESS pad opens the panel that edits its bollards and fencing**
(Tommy, 2026-10-13: "click on a bess pad and have that panel pop up …
idk why that disapeared"). The panel (`asm-panel`) only ever opened from an
assembly's PARTS, so a plain pad (Draw › BESS Pad with nothing ticked) had no
panel and the Omega-Core skid none either. `_shapeMouseDown` now opens it on
every pad: a plain pad becomes an assembly of one part in place
(`_padToAssembly`: same id, centred where it was, no fence or bollards until
set, re-anchored, drawn by the assembly renderer from then on); an assembly
opens it on a body click; the Omega-Core skid gets the perimeter fields
(`_skidProtection`) and the same panel headed as the skid. The fence sides,
bollards and the count the take-off reads are ONE drawer, `_drawProtection`,
cut out of `_renderAssembly` and handed a box: the assembly's parts, or the
skid frame. `scripts/tests/tpadpanel.js` (in `npm test`) runs the conversion
and pins the click, the drawer and the panel's guards.

**The BOM lists every battery placed from Draw › BESS Pad, and never calls a
traced array "ground"** (Tommy, 2026-10-13, from the BOM: "The battery that
we placed from NextNRG from the draw feature is not showing up in the BOM";
"it's showing as a ground mount, and we put this as a roof … it really
should just say solar, unless we go in and edit the array and choose it").
`buildBOM` gathered batteries only from guided-build elements and plain
pads, read by a field the pad tool never writes; it now counts every pad and
assembly off the drawing (not the master controller), rated as
`_ppCollectFleet` reads them, one *Energy Storage* line per product with its
catalogue key and brand. A traced area (`openAutoLayout` handed an outline)
lays out as `mount: 'custom'`: *Solar PV array (custom area)* on the BOM,
*CUSTOM AREA* on the drawing, left out of `omegaSolarByMount` so the server
prices it as plain PV at the size band; *Array — Edit Size / Capacity* has a
**Mount** choice (not chosen / ground / rooftop / canopy) applied before
anything is recomputed; the BOM emits one solar line per mount as drawn.
`scripts/tests/tnextnrg.js` §8 runs the census and the lines against a
drawing and pins the mount path.

## Dashboard member invitations (2026-10-05)

The workspace Team button now adds a named person with a role through
`/api/workspace-team`, using the existing audited `logic-members` writer.
Verified owners/admins (and verified ClearSky staff) can add company members;
outsiders still require the existing ClearSky `org_members` grant. The API
checks workspace status, membership and billing without requiring Logic Office.
No new collections or rules changes. Account creation, role checks, claims and
password-link generation stay server-side; passwords and reset links are never
returned to the inviting administrator. Email failures preserve membership and
are reported explicitly with retry/Forgot password guidance. Existing members
cannot be re-roled through this add-only door. People includes provisioned
members before their first presence record.

Signed-out workspace visitors now reach `/login.html` after one Firebase null
event; previously the redirect waited for repeated events Firebase never sent.
A restored session cancels the redirect. Tests cover permissions, company scope,
mail failure, existing accounts, duplicates, resend, the sign-in timer and a
mocked desktop/mobile browser flow. Production has no SMTP mailbox for this helper, so the dashboard falls back
to Firebase Auth password email after the server saves membership. Both email
paths failing retains explicit retry guidance. Real email delivery and production sign-in
remain deployment checks; no production accounts were changed.


## Sales compute screening parity (2026-10-03)

Sales Parcel Screening calls the same OmegaSiteIntel intake/gridScore engine
as the Site Map Parcel Screening Register. It now also calls the existing
Firebase-authenticated `/api/network-proximity` service for precise addresses,
with its existing billing/module checks. Fiber reach, route diversity and
connectivity-only data-center suitability remain separate from the power
score. Missing connectivity produces Verify; unfavorable connectivity holds
a compute candidate. A favorable power score cannot hide that gate.

The server adapter carries mapped circuit and pipeline evidence into the
existing grid engine. No new grid/fiber score formulas are introduced.
Pursuit gating and evidence normalization run in `api/_lib/compute-screening.js`;
the browser only requests provider results and renders/export them. Planning
MW from the existing voltage/acreage heuristic is explicitly not approved
utility capacity. Carrier bandwidth also remains unconfirmed.

Network failures retain the row, erase older connectivity evidence and mark
Verify. Address changes invalidate network evidence. CSV, print and site
review include the separate connectivity result. No new data collections,
credentials, tile subscriptions or tenant-specific core behavior.

## Sales Screening (2026-10-02)

The Sales hex now includes the Screening subject, with Parcel Screening and
BESS Portfolio Screening at `/screening.html`. The parcel tool reuses the
editor engine for single addresses and portfolios. BESS imports XLSX/CSV
portfolios, reproduces the supplied CSK full/half rubric, ranks every row,
and keeps missing evidence and unsupported sizes marked Verify.

Scoring and sizing run only in `api/_lib/portfolio-screening.js`, through
token, billing, organization, member and module checks. Parcel Screening is
owned by Omega Intel; BESS Screening by Omega Storage. Existing tool
allowlists and packaged read-only states remain authoritative. No new
collections or migrations are needed. Portfolios export as JSON or CSV.

Grid Atlas mutable request state is now isolated per invocation so
concurrent portfolio lookups cannot share another site's evidence.


Measured on 2026-09-06 against the sixteen repository snapshots. Every
"canonical" pick below is the SUPERSET build unless stated; nothing was
hand-merged inside a multi-megabyte file. Items under **TODO** are the
ports Claude Code does next, in order.

## Canonical picks

| file | taken from | why |
|---|---|---|
| `editor.html` | **ogisolar** (162,782 lines, OMEGA v4.24) | superset: osa = ogisolar −28 OGI-only functions; salesdemo = ogisolar −8. Joules/NextNRG/omega/sunesol/walters family (145,666 lines) is ogisolar −17,785 lines. |
| `index.html` | **joules.ai** (312 KB) | superset of cir (+6), concord/ogisolar (+217); zero tenant strings. Loads omega-brand + omega-tenant. |
| `projects.html` | **nextnrg** (52 KB) | +434/−84 vs the 7-way shared build. Hardcoded `nextnrg.com` fallback REPLACED with config/email-domain resolution. |
| `marketplace.html` | **nextnrg** (62 KB) | +341/−101 vs shared. Hardcoded WORKSPACES literal demoted to `LEGACY_WORKSPACES` fallback. |
| `omega-tools.js` | **clearsky-portal** (39.9 KB) | largest registry; nextnrg/sunesol carry a 19.6 KB subset. Added `catalog()` alias. |
| `omega-brand.js`, `omega-terms.js`, `omega-sso.js` | identical across 7–10 repos | byte-identical; verified by hash. |
| `omega-assets.js`, `omega-delivery.js` | joules/cir/walters | identical where present; treated as core optional modules. |
| `omega-legal.js`, `omega-legal-docs.js` | salesdemo | signing gate; core module. |
| every other `*.html` tool | largest copy across repos | see `git log` for the per-file source. |
| `api/*.js` (legacy 11) | largest copy across repos | `score.js` from osa, `validation.js` from nextnrg, rest from clearsky-portal. |

## What moved where

2026-09-21 pricing boundary: `omega-cost-model.js` and `omega-value-stack.js`
engines moved to `api/_lib/cost-model.js` and `api/_lib/value-stack.js`.
The root cost module now contains display labels/default duration and quote
badges only; the root value-stack file contains no engine. The estimator and
Site Finder request Firebase-authenticated `/api/price-site` results, including
accuracy bounds and financial outputs. Saved Site Finder estimates retain the
server response through `OmegaSiteSaves`; packet export waits for pricing.
Supplier/installer edits must be saved before the estimator can price them.

| destination | contents | from |
|---|---|---|
| `/admin/` | tools.csebuilders.com hub + `admin-console.js` (the MASTER INDEX) | clearsky-portal |
| `/console/` | alpha.clearskyomega.com ops console + intake + ops-data | omega-main |
| `/portals/finance/` | financing portal (fin_* collections) — separate product surface | finance-main |
| `/tenants/osa/` | JV partner portal, whole repo, own shell | osa-main |
| `/tenants/solela/` | ComEd pipeline shell (index.html) + IL data | solela-main |
| `/tenants/joules/` | omega-fleet.js, fleet.html, commission.html | joules.ai |
| `/tenants/tremco/` | tremco-netzero.js, preview (tremco-patches.js retired: the locked-tile Upgrade fix is in core `index.html`) | tremco |
| `/tenants/spatco/` | spatco-ev-estimate.html | SPATCO |
| `/tenants/cir/` | intake.html, queue.html (CIR's variants) | cir |
| `/tenants/<others>/` | logos + legacy `config.js` (kept for the fallback path) | each repo |
| `/docs/` | all README/INTEGRATION/PRICING/etc. markdown | clearsky-portal, salesdemo |
| `/workers/` | `comed-proxy-worker-v10.js` only (v2–v9 dropped) | clearsky-portal |
| `/scripts/` | backfill-orgid, check-rules, build_ilshines + NEW audit/seed | mixed |

Dropped: nine superseded Cloudflare worker versions, `_test_overlay.js`,
`overlay-demo.html`, duplicate PDFs/PPTX/XLSX binaries (kept in `/docs/`
where referenced), `sunesol-portal.zip`, `demo-clearskyomega.zip`.

2026-09-30 edge compute: the Compute tab's new Site Screen (editor patch
"EDGE SITE SCREEN", `rb-site-screen`) carries no logic of its own. It
gathers the drawing's chargers (`evChargerTotals`), battery
(`omegaBessFleet`), solar, the BTM panel's service inputs and the Battery
Sizer's bills, and posts them to `/api/compute-proforma` `screen`; the
hourly load balance was born server-side in `api/_lib/compute-site.js`.

## NEW in omega-core

**Self-serve signup (decided 2026-09-06):** `start.html` on the hub host
`app.clearskyomega.com` → `api/tenant-signup.js` creates the tenant
PENDING (work email only; public providers refused via
`api/_lib/public-domains.js`); `api/tenant-approve.js` (staff) flips it
live. Second person from the same domain auto-joins as member.
`omega-tenant.js` handles hub routing and the "being set up" screen.
`config.js` at the root is the ONE platform config (no tenant block).

- `omega-tenant.js` — hostname → `tenant_public/{host}` → `CLEARSKY_CONFIG.tenant`; post-auth entitlements from `omega_orgs/{org}` + `billing/current` + `members/{uid}`; hostname lock; suspension gate; wraps `OmegaBrand.resolve`.
- `omega-whitelabel.js` — what the PLATFORM is called for a white-labelled
  tenant. Wraps `OmegaBrand.platformName` the way `omega-tenant.js` wraps
  `resolve`. Loads directly after it on all nine pages that sign users in.
- `api/_lib/admin.js`, `api/set-role.js`, `api/opportunity.js`, `api/rfq.js`, `api/stripe-create.js`, `api/stripe-portal.js`, `api/stripe-webhook.js`, `api/tenant-branding.js`.
- `scripts/audit-counts.js`, `scripts/seed-omega-orgs.js`, `tenants/*/tenant.json`.
- `firestore.rules` / `storage.rules` with the control-plane blocks applied and `tenant_public` added.
- `vercel.json` hostname rewrites (alpha → console, tools → admin, osa/solela → tenant shells).

**Demoing and standing up a white label (2026-09-19).** Two gaps that were not
code problems but made the feature unusable by the people who sell it.

*Nobody could look at it.* `orgId` IS the email domain, so no ClearSky account
resolves to `cleancell.us` and a white label was invisible to its own vendor.
`?wlpreview=<orgId>` paints a signed-in page as one tenant, staff only. The
whole design is one distinction — **paint, never scope**:
`OmegaWhiteLabel.hydrate()` copies presentation keys off the previewed record
and pins `CLEARSKY_CONFIG.tenant.orgId` to the signed-in org.
`omega-bess-products.js` gained `catalogOrg()` for the same reason, kept
separate from `orgId()` so the split is legible in the code rather than in a
comment. `scripts/test-wl-preview.js` (71 assertions) mutation-tests the one
line — `{ orgId: mine || org }` — that would turn a branding feature into an
impersonation feature on `editor.html`, the page where `tenant.orgId` is born.

*Standing one up needed a service-account key.* `whitelabel-setup.html` writes
the four control-plane documents from a staff browser, using writes the rules
already grant an `@csebuilders.com` token. It refuses a cost basis, never
touches `tenant_public` (the one allowlist lives in `api/_lib/whitelabel.js`
and a browser cannot `require()` it), and reuses an existing active embed key
rather than minting a second. `scripts/seed-omega-orgs.js` stays canonical for
a bulk seed and for `tenant_public`; `scripts/seed-embed-key.js` stays
canonical for rotating, re-scoping and disabling keys, and its header now
records the second minting path rather than silently contradicting it.

*One mapping, three surfaces.* `tenants/<slug>/products.json` is the importer's
`--out` artifact, committed, and read by both the setup page and
`npm run demo`. No CSV parser exists in a browser. The committed Clean Cell
ladder is four PLACEHOLDER capacity slots — every row says so in `notes`, the
setup page warns on any row that does, and `test-wl-preview.js` asserts they
declare themselves, because a footprint drawn to scale on somebody's own lot is
the most convincing kind of wrong.

Runbook: `docs/DEMO-CLEANCELL.md`.

**White-label storefronts (2026-09-18, for Clean Cell USA).** Three surfaces:
the signed-in workspace renamed (`omega-whitelabel.js` + a `whiteLabel` block
on `omega_orgs`, mirrored through `api/_lib/whitelabel.js`'s allowlist to
`tenant_public`); a PUBLIC, unauthenticated, iframe-able storefront
(`embed/storefront.html` + `embed/loader.js`, authorised by a publishable
`embed_keys` key through `api/_lib/embed.js`); and an order spine (`orders`,
`embed_configs`, `api/embed-order.js`, `api/order-link.js`, `api/orders.js`,
`orders.html`). Full design, runbook and the list of what is NOT built:
`docs/WHITE-LABEL.md`.

### Logic moved server-side (CLAUDE.md § IP protection)

| what | from | to | why |
|---|---|---|---|
| public BESS sizing | would have been in `embed/storefront.html` | `api/embed-size.js` → `_lib/bess-engine.js` | The caller is a stranger on the open internet. Returns kW/kWh/duration; **never** `capexPerKwh`/`capexPerKw` or `paybackYr` derived from them — the sweep needs the cost basis to choose a recommendation, and one division inverts it back to the tenant's buy price. The sensitivity band is REBUILT with the capex column dropped rather than forwarded. |
| item price on an order | would have been the posted body | `api/embed-order.js`, re-read from `storefront.config.products` by SKU | A browser that could set `listPrice` could order 4 MWh for a dollar and hold a document saying we agreed. Quantity is the only number the customer chooses. |
| order pricing and lifecycle | — | `api/orders.js` | "Only ClearSky may price, but the tenant may always cancel" is a commercial arrangement. It cannot be expressed in `firestore.rules`, and it should not be, because the people who negotiate it will never read that file. |
| storefront catalogue publication | `equipment where vendorOrgId ==` (the obvious query) | explicit `storefront/config.products` | Those rows are the tenant's INTERNAL catalogue and carry cost on some of them. A "safe fields" filter is a list somebody has to remember to update, and the failure is silent and public. |
| tenant attribution on editor exports | hardcoded `poweredByLine()` | reads the white-label block | The proposal a designer hands their customer is the highest-value leak in the estate. |
| yard fit geometry | would have been in `embed/storefront.html` | `api/embed-layout.js` → `_lib/site-fit.js` | The placement sweep, the setback raster and the packing rules are the METHOD. Shipped to the browser, any tenant reads how OMEGA decides what fits where — the same reasoning `api/site-plan.js` already gives for itself. |
| address → point | inline in `api/greenfield.js` | `api/_lib/geocode.js` | One copy, now shared. Not IP (both sources are keyless and free) — it is server-side because the POINT is what authorises a metered parcel lookup, and a browser that geocoded for itself could ask us to bill a lookup for a place it invented. |
| tenant BESS products | nowhere — `BESS_CATALOG` was hardcoded in `editor.html` and no tenant could add to it | `omega-bess-products.js`, reading `storefront/config.products` | Not an IP move: an extension point. A white-labelled MANUFACTURER whose own guided build laid out a competitor's container is the failure this fixes. Additive and namespaced by org, because a saved project references a catalogue key. |
| parcel lookup chain | was only reachable from `api/parcel.js`'s handler | exposed via its `_helpers` seam | Cook County moved its layer in 2026. A second copy of the source order, timeouts and county extents would have drifted, and the drifted one would have been the one serving the public. |

## TODO — Claude Code sessions, in order

1. **Port the AHJ research block into editor.html.** The Joules family has
   `renderAhj, research, pass1, pass2, mergeResearched, ask, byTemplateKey,
   sysLine, toKeys` (≈ lines 23,800–24,300 of joules.ai/editor.html);
   ogisolar's build does not. Port it verbatim; do not rewrite.
2. **Extract OGI-only functions** from `editor.html` into
   `tenants/ogisolar/ogi-ext.js`: `root_OGI, ogiPanel, tierGate, snapTier,
   typologyAuto, siteParcel, siteSolarMwAc, siteStructures,
   siteSubstationKind, selectGen, hourFive, infraGap, retrofitCost,
   scheduleRisk, exitValue, conversion, unverified` and the 8 salesdemo
   deltas (`button, coverageOf, create, drop, links, picks, rating, update`).
   Add an extension hook in editor.html that loads `/tenants/<slug>/*-ext.js`
   when `OmegaTenant.tenant.shell` names it.
3. **Joules placeholder buttons** (`omegaJoulesSoon`, two ribbon buttons)
   → `tenants/joules/joules-ext.js` via the same hook.
4. **Diff the older editor builds** — SPATCO (73 K lines), iqgen (82 K),
   tremco (110 K), cir (140 K) — against canonical and list any function
   present there and absent in canonical. Expect none; confirm.
5. **Wire `verticals/{v}.defaultWidgets`** into the index dashboard palette
   (the `dashboard_layouts` code at index.html ≈ line 5150–5215) and add
   `omega_orgs/{org}/layouts/default` as the org-level starter.
6. **Opportunity/RFQ client hooks**: in editor.html, on SKU placement call
   `POST /api/opportunity`; in the BOM panel add "Request for Quote" →
   `POST /api/rfq`. Add the Opportunities/RFQ inbox widget (reads
   `collectionGroup('recipients')` and `opportunities` where vendorOrgId).
7. **account-settings.html** → branding form (logo upload to
   `tenants/{org}/`, `POST /api/tenant-branding`), members table with role
   dropdown (`POST /api/set-role`), "Manage billing" (`POST /api/stripe-portal`).
8. **admin/admin-console.js** → point the client inventory at `omega_orgs`;
   add a PENDING SIGNUPS queue (`omega_orgs where status == 'pending'`)
   with Approve/Reject buttons calling `/api/tenant-approve`; tier/addon
   editors, subscription-due, Stripe create.
9. **Move pricing/scoring logic server-side** per CLAUDE.md IP section:
   ev-cost-workbook unit-rate bands, valuestack dispatch. (Proforma math:
   done 2026-09-24 — `api/_lib/proforma-engine.js`, see the entry below.)
10. **Consolidate the orgAlias map** into one exported constant imported by
    the four clients (rules stay hand-mirrored).
11. **White-label `editor.html`.** ⚠ It now has an ACCESS GATE
    (`omega-editor-gate.js`) — signed-in user of an active tenant, failing
    OPEN on a missing record the way `tenantActive()` does. Anything added
    here must not turn that into a fail-closed check.
     Its export attribution and its BESS product
    catalogue are done (`poweredByLine()` reads the white-label block;
    `omega-bess-products.js` merges the tenant's own products into
    `BESS_CATALOG` and leads the dropdown with them; both are defensive and
    no-op when the tenant has nothing configured). **The head block is now DONE** (2026-09-20):
    `OmegaWhiteLabel.paintHead()` rewrites `apple-mobile-web-app-title`,
    `application-name`, `og:site_name`, the `description`, both icon links
    and the inline manifest from the tenant record, on every page that loads
    `omega-whitelabel.js`. It rewrites rather than find-and-replaces, so a
    head edited later needs no second pass, and it is a no-op for a tenant
    with no white label. Verified in Chromium; the `<title>` was already
    handled by the `brand()` block.
     **The count was wrong.** A full line-by-line read of all 175,813 lines
    found **45** user-visible branding strings, not ~29. The undercount was
    two families a grep for "ClearSky" cannot see: nine DXF/SCR/GeoJSON/PPTX
    export-provenance strings saying `Omega Site Pro` / `Omega Editor`
    (≈ lines 63014, 63405, 63942, 63952, 105755, 108768, 114869, 122125,
    123737) and four CRM-integration modal strings (≈ 2354, 72917, 72960,
    72145). Grep for `Omega` as well as `ClearSky` when finishing this.
     Still ClearSky-branded after the head fix: those two families, five PDF
    export headers (≈ 30628, 32039, 32078, 32104, 32412), three
    `createdBy:'ClearSky'` seed records (≈ 32770, 32824, 32843), and its OWN
    brand resolver (`CS_TENANTS` / `CS_BRAND` / `brandName()`, ≈ line 69840)
    which predates `omega-brand.js` and does not consult it.
    ⚠ NOT a ride-along on another change. The page loads neither
    `omega-brand.js` nor `omega-tenant.js`; adding them brings the HOSTNAME
    LOCK to a page that currently boots on hosts nobody has registered, so it
    needs its own test pass. Convert the strings with
    `<span data-omega-platform>` as you go — see `docs/WHITE-LABEL.md`.
12. **Editor → order link button.** `api/order-link.js` works and is callable;
    nothing in `editor.html` calls it. One button in the BOM panel: POST the
    placed SKUs and the system size, show the returned customer URL.
13. **Fold `api/greenfield.js`'s remaining inline helpers into `_lib/`.** Its
    geocoder now delegates to `_lib/geocode.js`; its county-slug FIPS map and
    listing parser are still inline. Low priority — it has no test, which is
    why the geocoder extraction was kept to three lines.
14. **Promote a site study into a real layout.** `_lib/site-fit.js` works in
    the same local-feet frame as `scripts/site-agent/example-site.json`, on
    purpose: a concept a customer accepted can be handed to
    `_lib/site-agent-planner.js` without reinterpreting its axes. What is
    missing is the evidence the planner demands — the confirmed service wall
    above all. That is a signed-in workflow, not a public one.

## Decisions made (2026-09-06)

- New workspaces go live only after ClearSky approval (`status: pending`).
- Work email required; personal providers are refused at signup.
- Same-domain colleagues auto-join as `member`.
- Trial length: 30 days (`TRIAL_DAYS` env, default 30).

## Decisions pending (Tommy)

- [x] Remove `sunesol.com` / `ogisolar.com` from `isConsoleViewer()`? — **done
      2026-09-18.** It is `isAdmin()` now. Forced by the OSA own-only inbox:
      every non-staff user that feature admits is at one of those two domains,
      so its guarantee rested on a browser filter while the rules said
      otherwise. JV members still reach a project by owning it
      (`orgId == userOrg()`) or by being on its roster (`isCollaborator()` —
      `userOrg()` in `orgsInvolved[]`); `tenants/osa/ingest-data.js` queries
      both and merges. ⚠ NOT LIVE UNTIL `firebase deploy --only firestore:rules`.
- [ ] Flip legacy `fin_projects/{projectId}/{file}` Storage write to `if false`?
- [ ] Same for `mkt_projects/` Storage write?
- [ ] Delete the deprecated `intake_requests` rules block (confirm collection empty first)?
- [ ] Which terms gate survives: `termsAcceptances` or `legal_acceptances`?
- [ ] OSA: sign-in domain / orgId for `tenants/osa/tenant.json`.
- [ ] Verify every hostname in `tenants/*/tenant.json` (they were inferred from the recipe `<n>.csebuilders.com` / `<n>.clearskyomega.com`).

## Verification before first deploy

```
npm install
FIREBASE_SERVICE_ACCOUNT="$(cat sa.json)" npm run audit > audit-before.json
npm run seed:dry            # read tenants/*/tenant.json, print the plan
# review, then:
npm run seed:apply
firebase deploy --only firestore:rules,storage      # from this repo
# Firebase Console → Authentication → Settings → Authorized domains: add
#   app.clearskyomega.com and *.clearskyomega.com (each tenant host)
# Vercel: add app.clearskyomega.com + wildcard *.clearskyomega.com
# grep the LIVE rules for isTenantAdmin, opportunities, tenant_public
vercel --prod               # to next.clearskyomega.com first, NOT a tenant host
# sign in as each tenant via adminDomains preview; compare project counts
FIREBASE_SERVICE_ACCOUNT="$(cat sa.json)" npm run audit > audit-after.json
node scripts/audit-counts.js --diff audit-before.json audit-after.json
```

## IP: logic that is still in the browser  (2026-09-06)

CLAUDE.md: *"Pricing, scoring, dispatch, eligibility, and financial modeling
logic runs in `/api/`, never in the browser"*, and it names **site viability
scoring** among the examples that must be server-side. Three engines added or
touched this session do not yet comply. Recorded here rather than fixed
quietly, because each is a real move with a blocker attached.

- [ ] **`computeInterconnectScore()` and the Project Intelligence panel
      (editor.html) — the site screen and the investability score.** Added to
      this list 2026-09-14 while fixing what they reported. The five factor
      weights (0.28 / 0.24 / 0.20 / 0.16 / 0.12), every scoring ladder behind
      them (hosting-capacity ratio bands, substation distance bands, permit-day
      bands, queue-month bands, parcel-fit bands), the 45/35/20 investability
      blend, the PURSUE / ADVANCE / HOLD thresholds and the economics term
      `rev / cost × 650` are all in the page. That is site viability scoring and
      financial modelling, both named in the rule.
      **The split:** the readiness checklist stays client-side — it only asks
      what the open project contains, and it needs no secrets. `/api/site-score`
      takes the ZIP, the state, the system size and whatever of `_SITE_DATA` is
      real, and returns the factors, the score and the decision. **Blocker:** the
      editor is expected to work with a dead network, so the API needs a
      graceful answer the page can render as "score unavailable" rather than a
      silent fall back to a local copy of the model, which would defeat the move.

- [ ] **`omega-site-intel.js` — the grid score.** The whole model ships to the
      browser: the 35/25/15/15/10 component weights, the voltage-to-MW capacity
      ladder, the distance bands and the hazard setback formula. Any tenant can
      read the screening methodology in devtools.
      **The split:** parsing, feature classification and geodesy stay
      client-side — they are mechanical, and the KMZ never leaves the machine.
      Only `gridScore()` moves, to `/api/site-score`, behind a token check and
      a `billing/current` read.
      **Not blocked.** `api/_lib/verify-token.js` (added this session) verifies
      a Firebase ID token against Google's public certificates and reads the
      caller's own billing record through the Firestore REST API, so this needs
      no service account. It is the reason the tool can be sold at Deluxe at
      all: a `data-cap` panel is an upsell, not a gate.

- [ ] **The permitting engine (`editor.html`, OMEGA PERMIT).** Templates, the
      review-type planning bands and the CPM pass are all client-side. Lower
      priority than the grid score — the code references are public and the
      jurisdiction packs are the asset — but the bands and the trigger logic
      are the product.

- [x] **BOM → partner routing.** Already correct. `api/rfq.js` owns the routing
      rule and `firestore.rules` refuses `create` on `rfqs` and its
      `recipients` subcollection to everyone else, so a browser cannot route
      its own BOM. The editor posts the whole BOM and the server decides the
      slices. **Blocked on `FIREBASE_SERVICE_ACCOUNT`** — this one needs to
      write, and the rules deny the caller that write by design, so the
      read-only path above cannot substitute.

- [x] **AI render (`api/render.js` + OMEGA AI RENDER in `editor.html`)**
      (2026-09-12). The function took any POST that passed CORS and spent the
      shared `GOOGLE_AI_KEY`; it now runs `authenticate()`, refuses a
      non-active tenant and honours `billing.toolOverrides.render === false`
      (staff bypass, degraded mode passes a verified identity through). The
      editor sends the ID token, tries the server FIRST and only falls back to
      the tenant's browser-held Gemini key when no service answers, retries
      only on a real 404 (never on a timeout, which could bill twice), and
      renders the result as a DOM node after a data-URL/https check.
      **Still open:** the response is base64 PNG inside JSON and can exceed
      Vercel's 4.5 MB reply limit at high quality — re-encode to JPEG or
      return a Storage URL. The browser-held Gemini key (`clearsky_gemini_key`,
      Settings › AI Keys) is an app-wide posture, not a render-specific one.

## Also outstanding  (2026-09-06)

- [ ] `/omega-settings.js` 404s on seven tools; `/omega-intake.js` on one.
      Nothing references `OmegaSettings` anywhere, and
      `interconnection-study.html` carries a "deploy it alongside this tool"
      fallback — so the module was planned and never written. Build it or drop
      the feature; it is a product call, not cleanup.
- [ ] No Storage rule for `referrals/{orgId}/{referralId}/{file}`. Attachments
      fail with `storage/unauthorized` and the block degrades to links-only, as
      its own footer documents. The documented rule lets any signed-in user
      write 25 MB under that path — widen `storage.rules` deliberately or not
      at all.
- [ ] Two CRM rows both named Fenecon (`c-1785202116727` "building",
      `c-1786550295378` "up"). The DUPLICATE RECORD badge is correct. Which one
      to delete is a data decision.
- [ ] `capTier: 'trial'` still to be set on `chileasing.com` — Tenants & Users
      → Manage → Editor cap → "designer only", signed in as clearsky-usa.com.

## The sidebar is written three times  (2026-09-06)

- [ ] `index.html`, `marketplace.html` and `projects.html` each implement the
      left nav separately. They have already drifted twice in ways that
      shipped: the My Applications toggle fought `style.display` on two of the
      three while the CSS collapsed with an `.open` class, and `projects.html`
      carried the submenu populator without `omega-tools.js`, so that list
      could never have had anything in it.

      Both are fixed, and a third bug of the same shape is available whenever
      somebody touches one page and not the others. The nav wants to be one
      shared partial or one `omega-nav.js`, the way `omega-brand.js` and
      `omega-tenant.js` already are — the marketplace copy's own comment
      explains that it was written separately to avoid depending on five of
      the dashboard's private internals, which is the right instinct and the
      wrong conclusion: the fix is a public API, not a third copy.

## Site Map Pro autopilot  (2026-09-11)

`editor.html` gained one inline module, `OmegaAutopilot` (after the Patch 55
OmegaSiteLocation block), that reads a URL contract and sequences functions
the page already had. Nothing in it runs unless `?address=` and `?auto=` are
both present.

    /editor.html?address=<urlencoded street address>&auto=bess|map
                [&mw=<n>&mwh=<n>][&mode=BTM|FOM][&from=jarvis|sms][&req=<id>]

`?id=`/`?project=` wins over `address` (the loaded project keeps its map).
Steps: geocode via `fetchMap()` → `POST /api/parcel` `{lat,lng}` with the
Firebase ID token (ring becomes a closed polyline pushed as `finishPolyline()`
does, then `_geoStampAll()` + `OmegaSite.setBoundary()`) → one Overpass query
for `way[highway]` + `way[building]` imported through `OmegaGIS.importText` as
`osm-context` (roads named `road <name>` so omega-site-intel classifies them)
→ the BESS guided build seeded exactly as Build > Solar + Storage seeds it,
driven through `_bgbStartPlacing` / `placeBgbAt` / `_bgbFinishRun` along the
axis from the parcel centroid to the road → `OmegaGridPrescreen.run` +
`saveToProject` + `feedSiteScore` → `openScorePanel()` → `saveProject()`.
Reports to `window.opener` as `{type:'OMEGA_AUTOPILOT', …, stoppedAt}` on the
same origin, only when `from=jarvis`. A fixed HUD (`#ap-hud`, bottom left)
shows each step and carries a Stop button; `window.__omegaAutopilot` is the
state for the console.

Two stops are human by design and stay that way: the system size when the
URL carries no `mw`/`mwh` (the guided-build modal opens; `stoppedAt:'size'`)
and the utility point of interconnection (the build pauses in `drawtrench`
at the meter; `stoppedAt:'poi'`). No catalogue unit is ever picked —
`BGB.cfg` stays the `GENERIC-BESS` placeholder and `S.bessList` is untouched.

Also in this change:

- **Parcel lookup moved server-side.** The Site Data Layers "Parcels" checkbox
  no longer writes the 2.4-acre "Sample Holdings LLC" stub with a DATA badge;
  `toggleDataLayer('parcel', on)` asks `OmegaAutopilot.parcel(lat, lng)` →
  `POST /api/parcel` (Bearer ID token; Regrid when `REGRID_TOKEN` is set,
  else the Cook/DuPage/Lake ArcGIS layers from the worker registry). The
  function ships separately; until it is deployed the row stays empty rather
  than invented.
- **`_siteScoreRefresh()` defined** (once, beside `renderScorePanel`). It was
  called behind `typeof` guards from the Grid Atlas pre-screen and
  OmegaSiteContext and defined nowhere, so an atlas result never repainted
  the Site Score panel.
- **`saveProject()` payload carries `autopilot`** (`S.autopilot`: request,
  address, size, parcel, roads, grid score, verdict, `stoppedAt`), so a run
  opened from a text message — no opener to report to — still leaves its
  result on the project record.
- **`_bgbState()` / `_bgbCurKind` exported.** The EV/BESS block is wrapped
  (`(function(){ 'use strict';` at ~57566), so `var BGB` is not a global.
  An accessor rather than `window.BGB` on purpose: fourteen `typeof BGB`
  guards outside that block (9189, 10709, 13197, 14924, 42645, 42657, 70845,
  79493, 79926 — the Solar + Storage seeding — 83731, 88885, 88939, 88956)
  have been dead since the wrap, and a global by that name would switch all
  of them on at once. Whether they should be live is a separate decision.

Pre-existing gaps noted, not fixed here (each contradicts CLAUDE.md's
"scoring in /api/" and "every /api function verifies the token"):
`computeInterconnectScore()` weights live in the browser (~28834);
`api/grid-atlas.js` checks only `GRID_ATLAS_KEY`, not a Firebase token, and
its default CORS list omits silmarillion (same-origin there, so not in play).
The design named the save function `_saveProject`; the file has `saveProject`
(async, wrapped on `window` twice) — `scripts/tests/tautopilot.js` checks
every name the module calls so the next rename is caught in node, not on a
site.

## Editor, battery sizing and fiber optimization — 2026-09-13

The editor in this snapshot incorporates the supplied September 12
`OMEGA-editor-full-pass.html` before applying this pass. The repository ZIP
remains the integration baseline for all other files.

- Native Site Visualizer changes operate on the existing drawing state:
  selection, move, rotation, uniform scale, model height/elevation/color,
  a native rectangular model block, and existing undo/redo controls.
  No Blender export is included. See `docs/OPTIMIZATION-REVIEW.md` for scope.
- Rectangular equipment uses its actual rendered height for 3D centering;
  shape outlines/table positions follow the same translation and scale as 2D.
  Overlap detection reports conflicts instead of hiding potentially real objects.
- The dedicated editor BESS engine moved from browser code to
  `api/_lib/bess-engine.js`. The standalone Battery Sizer's optimization,
  dispatch, economics, and associated report calculations moved to
  `api/_lib/battery-tool-engine.js`. Both use `POST /api/bess-size` with
  Firebase authentication and billing access matching the Battery Sizer's
  existing Standard tool tier. Deploy the API and both HTML pages together.
- Legacy claim-checking and ancillary finance calculations elsewhere in the
  editor/other finance tools are outside this pass. The pre-existing broader
  browser-logic migration backlog above is not marked complete.
- Grid Atlas includes licensed/imported routes in nearest terrestrial fiber
  analysis. GeoJSON import, source health, stale-response guards, fiber-specific
  OSM tags, and an authenticated same-origin licensed proxy were added/fixed.
  No national licensed route dataset is bundled. Existing Grid Atlas heuristic
  scoring remains a separate migration/validation item; proximity is not serviceability.

Run `npm run test:optimizer`. No database migration, live deployment, or
production writes were performed. Live browser and carrier-source acceptance
remain required. The older finance-portal copy of Battery Sizer is unchanged.
## Site agent v0.1 installed  (2026-09-12)

The bundle from `~/Desktop/omega-site-agent` is now in core: subagent in
`.claude/agents/`, planner in `api/_lib/site-agent-planner.js`, MCP server
and editor bridge in `scripts/site-agent/`, test in `scripts/tests/`.
Checksums verified before the copy. Offline tests pass from the repo.

**IP placement.** The planner went to `api/_lib/` and not the browser,
per the IP section above: placement search, clearance enforcement and the
A* conduit route are site-layout logic. `scripts/` is in `.vercelignore`,
so the MCP server and Playwright never deploy; the planner does, as a
library. It is not yet behind an HTTP endpoint with a token and a
`billing/current` read — it is called in-process by the local MCP server.
Wrapping it as `/api/site-plan` is the move that makes it tenant-safe.

**Two edits to the bundle as shipped.**
- `server.js` hard-required a `/editor.html` pathname. `vercel.json` sets
  `cleanUrls`, so the live editor 308s to `/editor` and the check refused
  it. Both spellings now pass.
- The README's host, `staging.clearskyomega.com`, is NXDOMAIN. `.mcp.json`
  points at `silmarillion.clearskyomega.com` instead. Either restore the
  staging DNS record or retire the hostname from CLAUDE.md and the README.

**Measured against the real deliverable.** `SAMPLE — 800 Progress Dr`
(Frederick MD, Gotion Grid 3.42 MWh / 1.71 MW, 480 V 3Ø) is a 12-sheet
permit set OMEGA already exports from a drawn site: cover, plot plan,
enlarged plot, demolition, one-line, signage, POI signage, equipment and
conduit schedule, BESS and gear pad details, grounding, fencing. The
sheets are not the bottleneck. The layout is, and that is what the agent
automates. What it does not yet reach on that sample:

| the sample has | the planner does |
|---|---|
| 4 equipment elements (BESS, switchgear/MDP, revenue meter, utility POI) | 2 (battery, switchgear) |
| 3 conduit runs (86 ft feeder, 15 ft metering, 26 ft service) | 1 |
| 127.3 ft of trench across those runs | one corridor, one surface |
| transformer and PCS nodes on the one-line | neither is placed |

So the v0.1 gap is not accuracy, it is topology: a meter and a POI node,
and a route graph over more than two endpoints. Those two extensions turn
the agent from a demo into the thing that drafts this set.

**Still unproven.** No signed-in editor run has happened. Geocoding, map
alignment, `_evAdd` placement, read-back and save are untested against the
live editor. Do that on a surveyed site before anyone relies on it.

## Trench lengths measure the ground, and undo leaves the scale alone  (2026-09-15)

Site designs came back with trench runs near double what Google Earth
measures on the same parking row (Menachem, 160 S Main St). Drawn runs
(`S._trenches`) were measured as `_polyLen(pts) / S.pxPerFt` in three
places (right panel, BOM civil lines, BOM summary), and `S.pxPerFt` was a
cache: refreshed on `zoom_changed`, rolled back by undo and by a tab switch
to whatever zoom the snapshot was taken at. One zoom level between two undo
points is exactly 2x on every length that followed, until the next zoom.

- `_trenchRunFt(t)` (beside `_polyLen`) measures a run from its `_geoPts`
  by haversine, same radius as `spherical.computeLength`, so a run and the
  conduit laid in it agree; falls back to pixels over `_viewPxPerFt()`.
- `_viewPxPerFt()` asks the live map for its scale and re-runs
  `_gmapAutoScale()` when the cache disagrees. Frozen plot and uploaded
  photo keep the cached value: there it is the record, not a derivation.
- `_dcfcConduitAlongRun`, `_connectToEms`, `_trenchToEms` and
  `_trenchUtilityToBess` take the view's scale, and a leg along a run takes
  its ground length the moment its anchor is cut.
- `undoLast` (FIX 6 core) and `_restoreCanvas` no longer overwrite a
  map-owned scale (`_viewOwnsScale()`); a calibrated photo still undoes.
- `scripts/tests/ttrenchft.js` covers all of it from the page's own code.

Not changed: the dimension tool already measures from the ground when the
map is live; on a committed plot it divides pixels by the scale fixed at
capture, which is correct as long as the scale is never rolled back, which
is what this closes.

**Trench once, cable many times** (same day, from the 160 S Main St sheet).
The legend read "Trench (panel→EVSE) 6 runs · 247.2 ft" and "Trench 138.5 ft ·
3 shared corridors" for a run Google Earth measures at 86 ft. The first is
materials and was right: six legs, each its own length back to the panel,
each carrying its own conduit and cable. The second was the excavation and
was wrong: `trenchTotals()` ran the corridor pass first, and two chargers
side by side make two coinciding legs, so each pair counted as its own dig
(10 + 45 + 86). The drawn-run pass now runs first: a run is one excavation,
the longest leg along it plus any lateral out to a device that was dragged
off it; coinciding legs already inside a run add nothing; hand-drawn
corridors and solo legs count as before. The legend now says "of conduit ·
in trench" on the material rows and "dug once · 6 conduits share it" on the
excavation line, and the permit sheet measures drawn runs through
`_trenchRunFt`. `_evTakeoff` already took `min(trench, dug)` for the cost
sheet, so the EV estimate follows without change.

**The interior feed is conduit, not a dig.** The Level 2 feed from the
service to the panel is `L2-INT` (EMT, inside the building) but it rides a
drawn run, so its 7 ft sat in the trench total, the drawn-trench footage on
the right panel and the BOM, and the permit sheet's corridor count. One rule
now, `_condIsIndoor(c)` (type contains INT, or the label says interior or
indoor), read by `trenchTotals`, the legend, and `_evFeetFromCanvas` (which
adds EMT for pricing, since EMT is never buried). `_trenchRunDugFt(t)` is
zero for a drawn run whose every leg is interior; the right panel, both BOM
figures and the permit sheet measure drawn runs through it. The trench line
is now what was asked for: the panel to the EVSE units, dug once.

**And it does not count at all.** The build stamped every leg it laid with
`route:'trench'`, the interior feed included, so the schedule printed
"TRENCH, IN-GROUND" for it, the callout said TRENCH, the permit notes'
trenching schedule and the PE CSV summed it, `conduitEstimate` bucketed it as
in-ground trench, and the sheet drew an excavation band under its run.
`_dcfcConduitAlongRun` now routes an interior conduit as `surface` (no
`trenchIn`); `_normalizeConduitRoutes()`, run from `updCondStat`, moves legs
saved with the old default the same way, leaving hand-drawn conduits and
any route the user cycled by hand (`routeExplicit`, set in
`cycleConduitRoute`) alone; `_dcfcRenderTrenches` paints no band under a
run whose only conduit is interior. Every consumer that keys on the route
is right without being touched.

**One trench, one line.** Only the two legs of a charger pair coincide
vertex-for-vertex, so only they formed a corridor in
`renderTrenchCorridors`, and banking them 9 px apart drew every run as two
parallel cyan lines with the other four legs hidden underneath ("it's like
you ran two lines", 145 West St). A corridor whose members are all legs of
a drawn run (`evRun`) is skipped: the run's own band is the trench, the
legs draw on its centreline, and `renderConduit` paints no per-leg band
for them. A hand-drawn conduit that coincides with a run's leg still
banks. Not yet on the live site: silmarillion still serves the build from
before this branch, which is where the 138.5 ft and 315.9 ft screenshots
came from.

## Financing portal: commission per partner, offers priced by the server, a deal room for every partner  (2026-09-16)

What was asked: when a capital partner buys a deal through the portal,
ClearSky's commission — a finders fee at milestones (Amperage Capital, 2.5%
at NTP and 2.5% at COD), a transaction fee built onto the price (Budderfly,
1% of the offer), both, or waived — is set per partner by a ClearSky
administrator, and a partner entering an offer sees the total price with it
applied. Every partner gets a deal room when their account is created; every
deal that reaches the portal is reviewed by ClearSky and pushed either to one
partner's room or to the marketplace. `finance.csebuilders.com` is to be this
repository's portal.

- **`omega-fees.js`** (root, ES5, UMD): `normalize`, `price`, `describe`. The
  one implementation; loaded by the portal and required by `/api/offer`.
- **`fin_orgs/{orgKey}.fees`** is the schedule. Admin-only: `tierHeld()` in
  the rules now pins `fees`, `feesSetBy`, `feesSetAt` on a partner's own
  writes, and a self-created org record may not carry fees. Set from
  Organizations → Set fees, or via `fees` on `POST /api/provision-partner`.
- **`POST /api/offer`** prices and files an offer. It re-asserts the rules'
  gate (partner, approved, not suspended; deal not awarded; open and unlocked,
  or held for them with a live window, or delivered into their room), reads
  the schedule off the org record, never the request, and stamps `pricing`,
  `feesApplied`, `feesSet`, `pricedAt`, `pricedBy`. The rules refuse every
  client any write to those keys (`noPricingKeys()`, `pricingUntouched()`).
  `dryRun` prices without writing; `reprice` lets ClearSky price an offer
  filed while the server was down.
- **The portal** shows the total price as the partner types (`#ofPricing`),
  sends the offer to `/api/offer`, and on 503/404/network files it directly
  with `pricingPending:true` — visible, never silent; an administrator
  prices it from the offer card. Offer cards show the fee block to the
  partner who owes it and to ClearSky, never to the sponsor.
- **Routing.** `fin_settings/intake.gateAll` (default true) stops every
  filed deal in Review. The approve dialog routes to ANY partner with an
  approved account, for a window or until released (`firstLookIndefinite`,
  stored as a hold a century out so the rules' live-window test still holds),
  and stamps `room.forOrg / forOrgId / state / deliveredAt`. Open deals can be
  pushed to a partner from Review. Partners land on a **Deal room** tab
  (held, delivered or awarded to them) with their fee schedule at the top.
  Approving a partner under People writes `fin_orgs/{orgKey}` and `orgId`
  on the profile — the room the rules can match.
- **Routing the host.** `vercel.json` rewrites `finance.csebuilders.com` and
  `financing.csebuilders.com` to `/portals/finance` (and `/dealroom`,
  `/battery-sizer`). Attaching the domains to the omega-core project is the
  manual step; `docs/finance-partner-setup.md` §6.
- **Not done here:** e-mailing a partner when a deal lands in their room
  (`/api/dealroom-send` exists but requires a data-room link); invoicing at
  NTP/COD (the milestone amounts are on the offer for whoever raises the
  invoice); a Cloud Function to sweep expired holds without a client open.
- Tests: `scripts/tests/tfees.js`. Rules changes need a deploy from the
  repo root before the portal's fee editor and `/api/offer` are honoured.


## Network proximity is a service, and Grid Atlas answers before the client gives up  (2026-09-17)

Two reports from the deployed editor on the Jersey Power Site, same morning:
the Parcel Screening Register said "Grid Atlas could not be reached" for a
parcel with 206 published substations inside 25 km, and the Network Proximity
button died on `PDB_ROUTE_FACTOR is not defined`. Thomas's ask on top: the
screen has to say whether there is fiber to support a data load, and the
network-proximity tool "needs to be perfect and access as much fiber data as
possible".

**Grid Atlas was not down. It was slow, and the client was impatient.** The
HIFLD host lost its substation service weeks ago (already noted in the file),
so every site fell through to the OpenStreetMap bundle — which in a dense
metro ran `out geom` over every power line in a 50 km box, 504'd on
overpass-api.de, and then, because the caller's 40 s budget applied to EVERY
mirror, could run 120 s against a 60 s function ceiling. Measured: 51 s to a
200 for the NJ point. The screen aborted at 35 s. Fixes in `api/grid-atlas.js`:

- Substations come from the ArcGIS mirrors `grid-atlas.html` always used
  (`SUB_SOURCES`, first answers in 0.3 s with NAME/STATUS/MAX_VOLT/LINES),
  tried before OSM. `HIFLD_SUBSTATIONS` still wins if set; an EMPTY answer
  from a mirror falls through rather than being believed.
- The Overpass bundle asks for power lines `out center`, geometry only for
  substations, pipelines and plants. OSM lines are read for `circuits` by
  voltage class, which needs no geometry; `nearestOnWay()` already falls
  back to the centre.
- `overpass()` gives the caller's budget to the first mirror only; the
  fallbacks get 6 s each, as its own comment always claimed.
- `screenCurrent()` waits 55 s, under the 60 s ceiling, for both services.

**Network proximity moved to `/api/network-proximity.js`** — the fiber half of
the same question, and the first implementation of the scoring rather than a
second one. `grid-atlas-national.js` computed a fiber score in the page from
PeeringDB/FCC/plant; `editor.html` computed facility distance from `PDB_FAC`,
a 136 KB static PeeringDB snapshot, using a constant inside a wrapped block.
The function asks six sources in parallel, each time-boxed and each reporting
ok / empty / failed / skipped with its elapsed time: PeeringDB facilities and
exchanges (live, keyless); FCC BDC business fiber at the point through
broadbandmap.com (`FCC_BB_KEY`, else "not checked" — never "no fiber");
OpenStreetMap telecom features by centre; the verified municipal/state plant
layers; an ArcGIS Online harvest of fiber feature services whose OWN metadata
extent contains the site (AGOL's bbox filter returned Broward County for New
Jersey); and the InterTubes long-haul conduit subset as a direct-line
estimate. Out of it: `fiber.score` (weights identical to the page's
`scoreFiber()` so the two agree), `fiber.verdict` — likely / plausible /
uncertain / unlikely with the reasons that earned it — a lateral estimate to
the nearest hard evidence with a $45k–$250k/mile construction band, and RTT
to the nearest carrier hotel. Smoke-tested live: Rockford found the city's
own conduit at 0 mi; the NJ point found 132 facilities within 80 mi and 60
Hudson at 0.08 ms; Frio County answered "uncertain, 52 mi to the nearest
carrier", which is the honest word for it.

Wired in three places: `OmegaGridAtlas.network()` in the shared client (sends
the signed-in user's ID token — the function requires one, via
`verify-token`, no service account); the Network Proximity panel, which now
renders the response and prints the route factor the service used; and the
screening register, where `mergeFiber()` carries the verdict on the intake as
`fiber`, a Fiber column, a detail block, nine CSV columns and a report tile +
fact line. The verdict sits BESIDE the grid score and is never averaged into
it. `scripts/test-network-proximity.js` (35 checks) is in `npm test`.

Left alone on purpose: `PDB_FAC` and `omegaNetworkProximity()` stay in
editor.html because the self-test at ~164930 calls them; delete both together
once that check is rewritten against the service. `grid-atlas.html` still
scores fiber in the page — pointing it at this function is the same "worth
doing, not urgent" note that file already carries for `/api/grid-atlas`.
`FCC_BB_KEY` is not set in Vercel; until it is, "service at the point" scores
its not-checked middle value and the verdict says so.

---

## Compute land lease — a second proposal tool, and its model in `/api/`

`sales-proposal.html` sells a PPA: we own the equipment, the customer buys the
output, and every number on the document argues about the customer's bill.
Distributed compute sells the opposite trade — the host owns nothing, buys
nothing and saves nothing; they rent us space, power and a fiber path and we
pay them. A fourth model button on that tool would have meant one document
arguing both directions, so this is a separate tool: `compute-proposal.html`,
registry key `computelease`, tier STANDARD to match `sales`.

**The logic moved to `/api/compute-lease.js` before it was ever written into a
page.** Per CLAUDE.md's IP rule, the four gates, the tranche classifier and the
lease rate card are in the function; the page collects inputs, calls three
evidence services, posts what they said, and renders the answer. There is no
pricing arithmetic in the HTML. The rate card is the commercial position of the
business — what ClearSky is willing to pay a host per kW and per acre — and
shipped in a single-file tool it would be readable by every tenant, by every
host a proposal is sent to, and by anyone who opens the network tab.

Disclosure is gated inside the function rather than at the registry: every
entitled caller gets the offer range, because a rep cannot negotiate without
it, and that is the whole point of the tool. The BANDS behind it are
staff-only, and so is `offer.components` — which discloses $/kW-year by
division just as surely as the card does. A tenant caller gets the number to
say in the room and the `rateCard.version` that produced it, marked
`disclosed: false`.

**The page fans out; the function only scores.** The obvious shape would have
been for `/api/compute-lease` to call `/api/grid-atlas`, `/api/network-proximity`
and `/api/parcel` itself. It deliberately does not. `network-proximity` is
time-boxed at 55 s against six external sources, under the 60 s ceiling;
nested inside another function that puts two timeouts in series under one
ceiling, the outer one dies first, and the rep is told nothing rather than
told about the two gates that did answer. So the three lookups run in parallel
from the browser — each gate visibly fills in as its source lands, which is
better to watch anyway — and the evidence is posted to the model. That makes
the evidence caller-supplied, which is the same trust boundary `api/score.js`
already documents: the tenant's own rep is not an adversary, and the thing
worth protecting is the rate card, not a distance anyone can measure on a
public map.

Three behaviours are load-bearing and asserted in
`scripts/test-compute-lease.js` (94 checks, in `npm test`):

- **Fiber is a hard gate and does not average.** A site that fails it is
  disqualified and NO offer is priced — `offer` is null, not a small number. A
  number on the page is a number a rep says out loud, and a rep must not be
  able to quote rent on a site that is not a compute site. Perfect power does
  not rescue it; the Illinois five-acre site is the precedent.
- **Unanswered is UNCONFIRMED, never zero.** The same distinction
  `api/grid-atlas.js` makes for a layer that did not answer. An unasked
  question drops the site to *indicative* and lands on the `asks` call list
  rather than counting against it — an empty site comes back incomplete with a
  full call list, not disqualified.
- **An unclassified tranche prices at the Tranche 1 floor, never the premium.**
  Not asking can cost us upside; it can never over-commit the rep in the room.

Grid Atlas rides in as a *secondary* signal on the power gate — a fifth of the
weight, and it can never turn an unconfirmed will-serve into a confirmed one.
That is the same warning `omega-grid-atlas-client.js` carries in its header:
substation proximity is not hosting capacity, and presenting the first as the
second is how a site gets sized against a line it is not connected to.

The proposal defaults to showing the host **the opening number alone**. The
band is three positions in a negotiation, not three estimates of the site, and
printing low–high hands the host the ceiling before anyone has said anything.
The whole band is a labelled option for an internal review copy.

⚠ **The rate card is a seed, not a comp set.** The bands are a defensible
build-up — pad rent as commercial ground, capacity rent per kW-year, a
narrow quality adjustment, a tranche premium, and the amortised fiber lateral
capped at a third of gross — but they are not verified comparables. Replace
them with real comps and bump `RATE_CARD.version` before they are quoted as
ClearSky's position. The version rides on every response so any proposal in
somebody's inbox is attributable to the numbers that produced it.

The sales-side counterpart is `docs/COMPUTE-SITE-QUALIFICATION.md` — minimum
site requirements, the tranche mapping with the three questions that settle it,
the discovery field set and the FAQ baselines. It is deliberately the same
model the function runs; change one and change the other in the same pass,
because a rep will trust whichever they read last.

Still open, and said plainly in that doc rather than implied: the 32-category
deep assessment is not in Omega and should be scoped off Ravi's merged
spreadsheet rather than invented, and this tool saves one site per org through
the standard `toolData` contract — there is no multi-site register on it yet.

### Land lease in the editor, and the proposal a tenant can send

Two things followed the tool: the Compute panel wanted the same screen on the
site already on the drawing, and the proposal had to carry the TENANT's name
rather than ClearSky's. Neither is a feature on its own — both are the same
problem, which is that a second surface now renders this document.

**`omega-compute-lease.js`** is that surface's other half, and the tool's. It
holds the fan-out (Grid Atlas, Network Proximity, the parcel record — parallel,
independently failable, each reporting its own progress) and the four-page
proposal. `compute-proposal.html` was refactored onto it in the same pass and
is ~340 lines shorter for it. The argument is the one
`omega-grid-atlas-client.js` already makes about the scoring model, only worse
here: two copies of a proposal generator means two hosts getting two different
offers from the same company in the same week.

Nothing in the client scores or prices. The gates, the tranche rule and the
rate card stay in `/api/compute-lease.js`.

**Branding is resolved server-side**, in the function, off the caller's own
`omega_orgs` record — `brand: { name, logoUrl, accent, tagline, resolved }`.
Not in `omega-brand.js`, because that file is not on editor.html's script list
and adding a sign-in-path module to the largest page in the repo to fetch four
strings is the wrong trade. Not in each page, because then each page decides
for itself what a blank field means and the two documents disagree. Staff read
their org too, skipping only the entitlement checks — a branding bug that only
shows up for tenants is a branding bug nobody at ClearSky ever sees. An unset
field comes back `''` and the page falls back to its own wordmark: deriving a
name from the orgId would put "concordenergyusa.com" on a customer's desk.

A logo is drawn on a white chip on the dark cover and page headers. That is
not decoration — `sales-proposal.html` carries a long note about exactly this
failure: a mark that is black-on-transparent vanishes on a navy footer, the
export looks right on screen, and it ships with an invisible logo. A white
chip works for every mark without needing a second white-variant file.

**Patch 130 (`OmegaLeasePanel`)** puts a Land Lease button in the Compute
tab's "3 · Size & Cost" panel, beside Compute Cost — which prices what we
build, where this prices what we pay to stand it somewhere. It injects next to
`rb-compute-cost` and Patch 114's PLAN moves it into the panel, the same way
every other compute tool gets there. The site comes from `_npxSiteLatLon()`
first, then `S`, then the map centre: the same three fallbacks in the same
order the Network Proximity panel uses, so the two panels can never disagree
about which point they are looking at. Evidence is fetched once and survives
closing the modal; every answer the rep types re-scores against it and never
re-runs a 55-second fiber lookup.

The parcel record prefills zoning and owner, and only where the rep has typed
nothing — their value wins, because they are looking at the site and the county
layer is looking at a database that was right in 2019. Parcel ACREAGE is
deliberately not prefilled into the leased-area field: we lease a carve-out,
not somebody's whole industrial park, and a number that looks agreed is worse
than a blank.

**The proposal opens in a window, and falls back to an overlay.** `window.open`
is tried first because a separate window is nicer — the rep keeps the proposal
beside the drawing. It is not relied on: a popup blocker eats it silently, it
was eaten in the first browser this was tested in, and a rep who presses "Open
the proposal" and gets an alert about pop-up settings has been handed a support
ticket instead of a document. The fallback is a full-screen overlay with the
document in an iframe — `srcdoc`, so there is nothing to revoke and no origin
to get wrong — printing through the iframe's own `contentWindow`, which prints
the four pages and leaves the host page's print rules out of it. The document
suppresses its own toolbar in that mode (`bare`), because two Print buttons a
centimetre apart is the kind of thing that gets clicked wrongly under time
pressure.
## 2026-09-17 · A national fiber map, and "how much fiber is here"

### What was wrong

`grid-atlas.html` had a `backbone` layer pointing at `/data/intertubes-backbone.geojson`
— **a file that was never built**, so the layer had been silently empty since
it was written. `grid-atlas-national.js` carried its own 53 city pairs and
routed them through OSRM's public demo server at runtime, twelve per site
analysis. `/api/network-proximity` carried the same 53 pairs as **straight
chords**. Three surfaces, three different answers, and the one a tenant sees
first was blank.

Underneath that, the tool could say how far the nearest carrier hotel was and
could not say the two things a data-center developer actually asks: *how much
fiber is here*, and *is there a second path*.

### What is here now

**`data/us-longhaul-fiber.geojson` — 317 corridors, 54,639 corridor miles.**
Built by `scripts/build-fiber-backbone.js` from the tables in
`scripts/fiber-corridors.js`, **routed over the road network at build time**.
That is the point: the central finding of InterTubes (Durairajan, Barford,
Sommers & Willinger, SIGCOMM 2015) is that US long-haul fiber is laid in
transportation rights-of-way, so the driving route between two cities is a far
better proxy for where conduit runs than the chord between them. All 317
routed on the first build; zero straight-line fallbacks.

Two provenance tiers, and they never draw the same:
- `src:'intertubes'` (53) — carries the paper's citation and its count of
  carriers sharing the conduit. Drawn solid and hot.
- `src:'corridor'` (264) — asserts that long-haul capacity runs this way and
  **asserts nothing about which carrier is in which ditch**. Drawn cooler.
  Carrier-on-segment is licensed data and belongs in `api/fiber-proxy.js`.

**`data/us-datacenters.geojson` — 3,885 US facilities**, merged and deduped by
`scripts/build-fiber-facilities.js` from Compute Atlas (CC BY 4.0), the Global
Data Center Map (credit required) and the CYBR capstone; 1,124 duplicates
collapsed. An operating facility is the strongest free evidence that
carrier-grade fiber was pulled to an address. **`facilityType` is load-bearing
and not cosmetic**: Compute Atlas tracks the generation built to feed these
campuses, so 113 of these rows are wind farms and gas peakers. They are
counted under `generation`, never as "nearest operating compute" — the first
build had a site in Tunica reporting a data center 13 miles away that was a
turbine field.

**`data/us-fiber-carriers.json` — 24 carriers**, from the Telecom Ramblings
network-map index, normalised to who actually answers the phone today
(CenturyLink and Level 3 are both Lumen; Sprint wireline is Cogent; Windstream
is Uniti; Masergy is Comcast). A call list with links to each carrier's own
published map — not geometry, and not a claim of presence.

### Logic that moved to `/api/` (per CLAUDE.md)

`/api/network-proximity` (`network-proximity-v2`) gained three things, all
server-side because the weights are the part worth anything:

- **`longhaul()`** now measures against the routed corridors and returns
  *every* corridor within 50 mi, plus **route diversity** — corridors folded
  to a 180° axis and counted once, so two readings of the same I-80 conduit
  30 miles apart is one path, not two. That is how a single backhoe takes out
  a "redundant" site.
- **`capacity()`** — the "how much fiber is here" answer: class (backbone /
  regional / metro / edge), route diversity, carrier presences, lit service,
  a **strand planning band** and the carriers to call. The band travels with
  its caveat attached in every surface, because a number without it gets
  quoted as a measurement within a week.
- **`dcSuitability()`** — the connectivity half of a data-center read, scored
  on corridor 30 / diversity 25 / carriers 20 / exchange 10 / comparables 15,
  and it says `CONNECTIVITY ONLY` in its own `scope` field. Power, water, land
  and tax are not in it.

The long-haul component of `score()` was also changed: half of it is now the
*second* independent path rather than proximity alone, because a site on a
stub was scoring as though it were on a ring.

### Wired in four places

- **`grid-atlas.html`** — the dead `backbone` layer now loads the real file;
  new `dc_registry` and `cable_landings` layers; a new **Fiber** preset; the
  Data Center preset gained the corridor, registry, IXP and colo layers. The
  renderer gained a per-feature `styleFor(props)` hook so a cited conduit and
  an inferred corridor cannot draw identically.
- **`grid-atlas-national.js`** — both the map layer and the site analysis now
  read the same prebuilt file instead of routing live. Six times the coverage,
  no OSRM round trip, and the page and the function finally agree. The live
  path is kept as a fallback and **says so in the layer status**, so a
  deployment missing the file cannot pass 53 conduits off as 317. The report
  gained a route-diversity row.
- **`editor.html` Network Proximity panel** — a second KPI row (class,
  diversity, strand band, DC fit), a corridor table with bearings, the
  regional call list as live links, the DC-fit component bars and the nearest
  comparables.
- **`editor.html` screening register** — the Fiber cell now reads
  *class · diversity* rather than distance-to-carrier, a **DC fit** column was
  added, the detail view gained capacity and comparables rows, a
  `fiber_single_path` flag is raised, and the CSV went from 23 to 42 columns
  (header and row arity verified to match — a mismatch silently shifts every
  column).

`scripts/test-network-proximity.js` is now 68 checks. The Frio County test
changed its assertion on purpose: it used to read "far from every published
conduit" at 100+ mi, because the old 53 chords never passed through south
Texas. The routed San Antonio–Laredo corridor runs down I-35 straight through
it, so the honest answer became "on a corridor, but single-threaded". That
change is the whole reason for routing the geometry.

### Open

- **`data/us-cable-landings.geojson` (111 US landing stations) is LICENCE
  UNCLEARED and off by default.** The compilation is TeleGeography's
  commercial research product and the repository it came from mirrors their
  public API. Confirm redistribution terms before this is enabled for a
  tenant. Everything else here is CC BY 4.0, credit-required or public domain,
  and the attribution rides on every feature as `attrib`.
- Carrier-on-segment is still unanswerable from free data. `api/fiber-proxy.js`
  is where GeoTel / FiberLocator / LandGate lands when a licence is bought;
  the corridor layer is the free approximation until then.
- `scripts/build-fiber-facilities.js` reads from `~/Downloads`. Point `--src`
  at wherever the source datasets live before re-running it.
- `FCC_BB_KEY` is still not set in Vercel, so "service at the point" still
  scores its not-checked middle value and the verdict still says so.

---

## 2026-09-18 · Public fiber route evidence, shared by both tools

### The dataset, stated exactly

10,345 public records, verified against the manifest and its SHA-256 hashes:
195 OSM ways explicitly tagged optical fiber, 1,681 OSM telecom ways whose
medium is **unspecified**, 5,996 OSM telecom facilities, and 2,473 California
MMBI design/partner/status line parts. The manifest states its own limits in
machine-readable fields — `complete_national_route_inventory: false`,
`fiber_strand_records: 0`, `site_service_records: 0`,
`available_capacity_records: 0`, `no_evidence_meaning: "unknown; never no
fiber"` — and nothing in this integration contradicts them.

Optical routes exist in 13 states; facilities in all 50. Those are record-
presence counts, not coverage estimates.

### One library, two tools

`api/_lib/fiber-evidence.js` is the only interpreter. Grid Atlas reaches it
through `api/fiber-screen.js`; the Site Map Editor reaches it through
`/api/network-proximity`, which now requires it directly. Same classifier,
same four buckets, same nulls — so the two tools cannot disagree about one
coordinate, which was the whole requirement.

### Boundary support — new, and the reason it was needed

The package shipped point-only. `screenArea()` measures from the site
**boundary** and returns 0 when a route crosses the parcel. On a 200-acre site
the edge and the centroid differ by half a mile, and the edge is the one a
lateral is built to; quoting the centroid overstates every row. Point and
boundary answers both carry `measurement_method` and `measured_from`, so one
can never be read as the other.

`editor.html` gained `_npxSiteRing()`. `_e5Ring()` could not be reused: it
reads `sh._geoBoundary`, which is stamped from `sh.boundary` — the auto-layout
field — and never from `sh.pts`, so a parcel traced with `OmegaSiteRoles` was
invisible to it. The new extractor takes the role-tagged shape through
`OmegaSiteRoles.pts()` (rotation is a live render transform, not baked into the
stored points), expands rect shapes via `_alShapePts`, and falls back to
`_savedMapState` because `_liveMapState()` deliberately returns null on a
frozen plot. When no ring can be built it sends none, and the panel says the
measurement came from the point.

### No existing score moves — and two that should, but not here

The evidence is reported beside the analysis and folded into `score()`,
`verdict()`, `capacity()` and `dcSuitability()` **nowhere**. Those numbers are
already published on saved rows and in the screening register.

Two pre-existing bugs were found and deliberately **left alone**, because
fixing them changes published figures and that is its own decision:

- `grid-atlas.html` **Fiber Confidence** scores absent fiber as **0** across
  ~70% of its weight, so "no mapped route" is today indistinguishable from
  "confirmed route, far away".
- `grid-atlas.html` **Data Center Site Report** falls back to **15/100** for
  unknown fiber at 24% weight.

Both are the exact bug class this work was required not to introduce: unknown
treated as confirmed absence. `api/grid-atlas.js` already has the correct
pattern at `weightedScore()` — a null part drops out of **both** numerator and
denominator, commented "UNSCORED IS NOT ZERO". These two should be moved onto
it in a separate, deliberate change.

Also unfixed and worth knowing: `OmegaNPX.open()` can never open the panel and
the status-rail carrier cache is permanently null, because both depend on
`_npxInner`, which does not exist anywhere in `editor.html` — the renderer is
`_npxBody`. Any validation driven through `OmegaNPX` reports a false failure.

### Deliberate changes to the vendored control

- Layers default **off**, behind `CLEARSKY_CONFIG.fiberLayersOn`. Upstream
  shipped two **on**, costing every Grid Atlas visitor ~5.8 MB and ~6,200
  features before touching anything, against a page whose own convention is
  all-layers-off with viewport-scoped loading.
- Control moved `bottomleft` → `topright`. `bottomleft` renders underneath the
  Grid Layers rail; confirmed by screenshot before and after.

### The installer was reviewed and NOT run

`scripts/install-fiber.py` is vendored for reference. It covers only Grid
Atlas, touches nothing in the Editor, copies no files and verifies no
prerequisites, and its `vercel.json` edit appends the `api/fiber-screen.js`
entry **after** the `api/**/*.js` catch-all. The equivalent edits were made by
hand, with the function entry placed **before** the catch-all, matching how
`network-proximity` and `render` are already declared.

### Open

- **Not done: persistence and staleness.** A fiber assessment is not yet
  written to the project record. `saveProject()`'s payload is an explicit
  allowlist (editor.html:25246–25313) with a matching restore block, and a
  field added through either `saveProject` wrapper silently never persists —
  `OmegaVersion.stamp()` sets `S.omegaVersion` and it is provably never
  written. The correct precedent is `omegaSizing` / `OmegaRecord.persist()`.
  Marking an assessment stale on geometry change needs a boundary hash; note
  the boundary can change identity without any vertex moving.
- **Not done: Grid Atlas site-detail fields.** The vendored control renders its
  own floating panel with counts and three routes; it does not write into the
  page's Site Analysis panel, and it shows no evidence date or per-route
  serviceability. It also binds its own `map.on('click')` rather than reading
  the page's `pinLatLng`, so its "selected site" and the page's pin can differ.
- `window.OmegaFiber` is already bound to the operator-entered, carrier-
  confirmed route record. The public-evidence module must never take that name:
  it is the stronger verified evidence the requirements say to preserve.
- The 1,681 unknown-medium OSM ways overlap the live OSM query
  `network-proximity` already runs. They are kept in their own bucket and out
  of `hard[]` precisely so one cable is not counted twice at two distances.

---

## 2026-09-18 · Two live scoring bugs, and the rest of the fiber integration

### The bugs — unknown was being scored as confirmed absence

Both in-page scores in `grid-atlas.html` fed a constant in for every factor
whose layer was switched off, then weighted it as though it were a
measurement:

| Score | Factor | Weight | Value when never measured |
|---|---|---:|---|
| Fiber Confidence | mapped route | 45% | **0** |
| Fiber Confidence | FCC coverage | 25% | **0** |
| DC Site Report | fiber | 24% | **15/100** |
| DC Site Report | water | 14% | 30/100 |
| DC Site Report | flood | 12% | 85/100 |

Fiber alone is **70%** of the confidence score. A site nobody had looked at
scored the same as a site that had been looked at and found wanting, and the
DC report printed "Challenged for DC scale" about parcels with no fiber layer
loaded. That is a false negative that reads exactly like a finding.

Both now use `wScore()`, which is `weightedScore()` from `api/grid-atlas.js`
ported into the page: **an unmeasured factor drops out of the numerator AND
the denominator**. A factor whose layer IS on and which found nothing is a
genuine low reading and still counts — "looked and found none" and "never
looked" are different answers and this is the line between them. An entirely
unmeasured score renders as an em dash, never as 0, and the caption names the
weight that went unmeasured. `scripts/test-grid-atlas-scoring.js` lifts
`wScore` straight out of the page so the test cannot drift from it.

### Persistence and staleness

`omegaFiber` / `omegaFiberAt` are written in the save payload **literal** and
restored in `_loadProject`. Both halves, because this payload is an allowlist:
a field set by a `saveProject` wrapper is never written (`OmegaVersion.stamp()`
sets `S.omegaVersion` and it provably never persists), and a field saved
without a restore line is written forever and read never.

The record is compact by design — verdict, provenance and the two nearest
records, not the whole response — because `_shedIfOversize` can drop project
data to fit the document. `siteHasFiber` and `availableCapacityGbps` are
stored as `null`, never `false` or `0`: the null is the finding.

`_npxSiteKey()` hashes the point and the boundary ring at ~1 m precision. A
saved assessment whose key no longer matches raises a stale banner rather than
letting old distances sit under a new outline. Known gap, stated in the code:
a boundary can change **identity** without any vertex moving, and a geometry
hash cannot see that.

### Grid Atlas site details

The four datasets are registered as native layers (`pf_routes`, `pf_unknown`,
`pf_design`, `pf_facilities`) so they appear in the Grid Layers rail, and a
"Public route evidence" section in Site Analysis shows route distance,
operator, source, evidence date and serviceability/capacity status. Route
proximity is kept separate from facility proximity, and unknown-medium lines
and planning records are labelled as not-confirmed-optical.

They are **deliberately absent from `fiberKeys`**. Adding them to the
nearest-fiber winner would move Fiber Confidence and the DC Site Report on
every covered site.

Two bugs found by running it rather than reading it:
- `nearestLine()` returns `{props, km}` and `nearestPoint()` returns
  `{f, km}`. Reading `.props` off a `nearestPoint` result is `undefined`, and
  the first field touched was `.operator` — which threw and took the entire
  Site Analysis panel down, because `analyze()` builds one string and renders
  once. The panel silently stopped at "Connectivity".
- `nearestLine()` has no radius, and the California layer is national, so a
  site in Indiana was told its nearest planning route was **2,415 km** away.
  Capped at 80 km, matching the radius the rest of the panel reasons in;
  beyond it the answer is "none within 80 km".

### Still open

The `omega-core-main.zip` package (26,371 published features across 29 states
+ DC) remains unmerged. It is a different package built on a stale ~Sep 12
snapshot and it collides with this one on `api/_lib/fiber-evidence.js` — two
interpreters of two datasets, which is a reconciliation, not a copy.

---

## 2026-09-18 · The published route inventory, folded into the one library

### What arrived, and what was wrong with how it arrived

`Omega-Grid-Atlas-Fiber-Integrated.zip` carried a second dataset — 26,371
published line features across 30 states and DC, sharded one GeoJSON per
state — and it resolved the earlier filename collision by **renaming rather
than unifying**:

| Endpoint | Interpreter | Dataset |
|---|---|---|
| `api/fiber-screen.js` | `fiber-screen-evidence.js` | `data/fiber` (10,345) |
| `api/fiber-site.js` | `fiber-evidence.js` + `fiber-inventory.js` | `data/usa-fiber` (26,371) |

Two interpreters and two endpoints means the same coordinate can return two
different answers depending on which tool asks — the exact thing this work was
told to prevent. That snapshot was also stale in the usual way: `mission.html`
80 KB behind `main`, `editor.html` 163 KB behind, and none of this branch's
work present.

So only the **data** was taken, plus its best idea, and both were folded into
`api/_lib/fiber-evidence.js`. There is still one interpreter, one classifier
and one set of nulls. `fiber-screen-evidence.js`, `fiber-inventory.js` and
`fiber-site.js` were deliberately not merged.

### Sharded and lazy, because 68 MB is not 11 MB

`load()` reads its dataset eagerly; that is affordable at 11 MB and not at 68.
The inventory is read per state, only when the query bbox meets that state's
bbox, with a second per-feature bbox rejection before any geometry maths, and
a **bounded cache** (6 states) so a warm serverless instance answering queries
across the country cannot end up holding all 68 MB resident.

Measured: Chicago cold 314 ms / warm 87 ms; Portland cold 412 ms against
Oregon's 5,073 features; an empty Wyoming point 116 ms returning
`no_route_evidence_in_loaded_sources`.

### Category is not medium — the mapping that mattered

16,530 of the 26,371 records carry `category: "unknown"`, the largest bucket by
far. That means the **publisher did not state whether the route is in
service**. It does not mean the medium is uncertain: every source layer in
this inventory is a fiber layer.

That is a different claim from the OSM `telecom_route_unknown` bucket, where
the medium itself is unspecified and the line may be copper. Filing
status-unknown fiber under "medium unknown" would invent a doubt the source
never expressed, so it maps to `fiber_route` with its status surfaced verbatim
as "not stated by the publisher". `planned` and `inactive` are **not**
proximity-eligible and fall to `planning_routes`, which is what the shared
classifier already does with an ineligible route.

### On the map

`data/usa-fiber/overview.geojson` (10.7 MB, all 26,371 simplified) is a
national layer, off by default. **Status is the styling, because status is the
finding:** planned draws dashed amber, inactive dotted grey, existing solid
teal, and status-unstated thinner rather than being promoted to look like
confirmed plant.

Site Analysis reads both inventories. They name the same facts differently —
OSM-derived features use `operator`/`operational_status`, the published
inventory uses `carrier`/`routeStatus` — so both keys are read rather than
printing "unknown" over data sitting under another name.

### Deploy

`includeFiles` on both `api/fiber-screen.js` and `api/network-proximity.js` is
now `data/{fiber,usa-fiber}/**`. Same tracing gap as before: the library builds
its paths at runtime and `@vercel/nft` cannot follow them, so undeclared data
is an ENOENT that only appears once deployed.

### Open

Nothing about the two datasets is de-duplicated across sources. They publish
different records from different agencies, and silently collapsing them would
drop provenance a user is entitled to see; each source already guarantees
uniqueness by id within itself.

## 2026-09-20 — detailed priority-state fiber maps

Merged the supplied nationwide inventory additively into the current core:
30,580 source map records / 218,350 published line parts, with partial geometry
in 40 states plus DC. Added CNS Massachusetts and Nichols/STN New York public
route sources. All baseline detailed coordinates are retained. New Jersey,
New York, Connecticut and Massachusetts remain especially incomplete statewide.

Grid Atlas and `usa-fiber-map.html` now share `omega-published-fiber.js`:
priority state navigation, status/source filters, publisher popups, overview
and detailed state loading, bounded caching and cancellation of stale draws.
State links open the Fiber project profile. Layer selection remains in Settings.
Public fiber checks occupy the same drawer; duplicate floating layers are removed.

The shared server evidence library reads lossless `data/fiber-api/*.json.gz`;
Vercel explicitly bundles `data/{fiber,fiber-api}/**`. Border-state records are
deduplicated by source ID. Missing deployed data now fails visibly. Authenticated
site checks calculate distances server-side; display overviews are never used for
site distances. The existing legacy grid scoring code is unchanged except that
synthetic, estimated and design-only layers no longer feed the nearest-fiber
input. Historical road-derived corridors are absent from project presets.

No editor, tenant, billing, Firestore schema or deployment-project replacement.
The editor's existing `publicFiber` integration automatically receives the same
expanded inventory. See `docs/FIBER-PRIORITY-STATES.md` for counts, acquisition
gaps, source references, refresh commands and verification.

---

## Omega Logic — tracking and fulfilment (2026-09-20)

The umbrella over the whole chain: an order arrives, money clears, a works
order is raised, units are scanned across ten benches, each carries its own
record, it ships, the balance clears. `⬢ Omega Logic` on `mission.html`,
fed by `api/logic-summary.js`, arranged by `api/_lib/logic.js` (pure, 59
assertions in `scripts/test-logic.js`).

**Staff-only and cross-tenant, and that is the product decision.** This is
ClearSky's view of every tenant's floor at once. `admin/tenant.html` is
already one tenant's view of themselves, and `portals/customer/` is one
buyer's view of their own order. Three surfaces, three audiences, one set of
facts underneath — `api/_lib/plant.js` decides where a unit may move and
`api/_lib/portal.js` decides what milestone an order is at, and neither
decision is re-implemented anywhere else.

**It is an endpoint although `api/orders.js` says reads are not.** That file
is right for `orders.html`, which is scoped to one tenant and lets the rules
decide. This is a join across `orders` → `plant_works_orders` →
`plant_units` on `orderNo`, which no rule can follow, and staff read
everything so there is no scoping work left to do.

### What is actually built, as of this entry

| stage | state | owner |
|---|---|---|
| Order intake | live | `api/embed-order.js` |
| Deposit | live under Omega Logic | QuickBooks installment invoice, `api/_lib/qbo-sales.js`; reconciled by `api/logic-worker.js` every 5 min |
| Works order | live under Omega Logic | `api/_lib/logic-workflow.js` `release()` on a verified deposit; `api/plant-release.js` remains the staff-pressed path for orders outside it |
| Production line | live | `api/mes-scan.js`, `api/mes-test-result.js`, `api/plant-control.js` |
| Unit record | live | captured at release; read back by `api/my-orders.js` (customer milestone) and `api/logic-plant.js` |
| Shipment | live under Omega Logic | `finish(orderId, caller, shipment)` — carrier and tracking, after every serial is Ready |
| Final payment | live under Omega Logic | balance invoice queued at quality release; shipment waits for it |

*(Rewritten 2026-09-21. The earlier entry read "not built" for deposit,
shipment and final payment and "partial" for the works order; PRs #65 and
its neighbours landed the whole chain for orders carrying `logic`. An order
placed through the public storefront and never priced under Omega Logic
still has none of it — which is a state, not a gap.)*

### The rule the whole view is built on

**A stage that is not built reports as absent, never as zero.** `collected`
is `null`, not `0`. An unshipped order has no shipment record rather than an
empty one. And `deposit: true` — the boolean the Clean Cell demo carried as
a stand-in — is explicitly NOT money: only an object with a paid timestamp
counts, and the view labels any order still carrying the flag. The first
collected-cash number in this estate is the one people will believe.

The same discipline covers the floor: a failed or clipped unit read returns
`known:false`, the board renders empty, `milestoneOf()` falls back to the
order status rather than claiming progress, and `totals.unknownFloors`
counts those rows — so "nothing on the line" and "we could not see the line"
are never the same number.

### The payment rail, and the rule it will break

Thomas chose **QuickBooks invoice + payment link** over Stripe on
2026-09-20, having been shown that it breaks the never-write discipline in
`api/_lib/qbo.js`. That header says a write path "should be an argument, not
a patch", so when it is built:

- the write path goes in its own module, not spread through `qbo.js`;
- `qbo.js`'s header is rewritten to record the decision rather than left
  claiming OMEGA never writes, which would then be false;
- the Stripe code on `main` is NOT the model. It is platform SaaS billing —
  `billing/current`, tiers, subscriptions, `invoice.paid → lastPaidAt` — and
  shares nothing with an order payment but the vendor.

`portals/finance/` is the project-finance deal room (`fin_*`, developers and
capital partners). It has nothing to do with order payments but the word.

### Rules and indexes

`docs/firestore.rules.plant.addendum` had never been applied — `grep -c
plant_ firestore.rules` was 0 — and its four indexes were not in
`firestore.indexes.json`. Both are now in the tree and **neither is live
until `firebase deploy --only firestore:rules,firestore:indexes` runs**.
Confirm the way CLAUDE.md says to, against the LIVE rules:

```
grep -n 'match /plant_units' firestore.rules
```

The addendum could not be pasted verbatim: its `plantOrg()` fell back to
`myOrg()`, which does not exist in these rules. `userOrg()` is the real name
and already folds through `orgAlias()`.

## Omega Logic OEM workspace and accounting workflow — 2026-09-21

Built on the merged `main` implementation, not a second orders system.
`/omega-logic` is the private owner destination in the Where to chooser;
`?org=cleancell.us` opens the OEM office and links its existing public embed,
customer portal, white-label designer/setup, new `/plant/` workspace and the
scoped Mission view. The private directory and commercial/bank controls require
verified `tom@clearsky-usa.com` server-side. Active OEM members/admins can use
their org-scoped operational surfaces; buyers keep the existing email-isolated
projection API. No agent was created: the user deferred that separate priority.

Commercial logic lives entirely in `api/_lib/logic-policy.js`,
`logic-workflow.js` and `qbo-sales.js`. Explicit customer-price approval is
separate from the legacy internal fulfillment price. Terms snapshot to each
order: 30% down on receipt by default, account overrides respected. ClearSky's
configurable initial 0.25% processing fee is added to the price and disclosed
separately; actual provider fees are not guessed. Omega Logic subscription
billing stays on the existing SaaS billing rail; the bundle includes platform
lite and white-label sitemap resale, not anonymous full-editor access.

The authorized exception to the former read-only QuickBooks policy is now
implemented: owner OAuth connection, company-pinned customer/invoice writes,
stable request IDs, serialized token refresh, HMAC webhooks, durable worker
leases/retries, invoice links and verified Payment allocations. Accepted +
deposit-paid orders reserve eligible serialized stock transactionally and
release the manufacturing shortage. Actual serial registration, genealogy and
scan/test readback live in the factory workspace. Ready orders queue the balance
invoice; shipment records require complete passed units and reconciled payment.
No client-paid boolean or invoice credit balance can release work.

The bank rail is intentionally **not represented as complete**. The user plans
to wire CleanCell but has not selected a bank integration. The office prepares
OEM proceeds from bank-confirmed cleared receipts and records completed wires;
it never calls a bank or treats a QuickBooks accounting entry as a sent transfer.
Settlement-provider automation, beneficiary verification and automatic wires
remain launch dependencies, as do accountant-approved installment/tax mapping,
Intuit sandbox validation, deployment, real catalog/website installation and
applicable subscription configuration. See `docs/OMEGA-LOGIC-OPERATIONS.md` for
the rollout checklist, operational caps and known exclusions.

Verification: `npm test`, `npm run test:logic`, inline HTML/script resolution,
structural rules checks and local browser fixture inspection. Workflow tests
mock Firestore/Intuit; no live invoices, transfers or production data were
created by these tests. Rules/index changes in this worktree are not live until
deployed. `scripts/preview-logic.js` is a loopback-only, read-only UI fixture,
clearly labelled as test data, with no Firebase/payment connection.
# Editor Lite shell — September 2026

`editor-lite.html` / `editor-lite-logic.js` embed the canonical `editor.html`
on the same origin. No engine is copied and no bundled build is introduced.
The shell replaces the visible ribbon with a bounded canvas, minimal tools,
and guided-build controls. BESS, compute, EV and solar entry points use the
existing engines; exports and saves also remain canonical. A generic BESS
target is explicitly a concept, not a catalog product or fulfillment order.

`api/editor-lite.js` checks verified tenant membership, active Omega Logic
subscription and `billing/current.editorLite` module grants. Guided requests
recheck their module server-side. These are product/entry-point controls, not
DRM on downloadable JavaScript: Firestore rules continue to isolate project
data. Existing engine pricing/modeling debt is not represented as fixed here.
White-label owner previews paint the OEM brand but save to the owner's own
workspace; they never impersonate the OEM. Ordinary Lite accounts opening an
old full-editor link are redirected by `omega-editor-gate.js` to the shell.

## Customer Editor Lite boundary — September 21, 2026

The same shell now supports `?customer=1&org=<supplier>`. Buyer auth is owned
by the shell and deliberately does not run platform tenant auto-enrollment.
The canonical engine iframe uses `?customerEngine=1`: `_initFirebase` and the
platform capability resolver do not initialize there. It is a drawing engine,
not an alternate route into platform projects. A same-origin parent bridge
controls presentation; it is not a security boundary or DRM.

`api/customer-design.js` resolves verified email through the existing supplier
customer pointer and writes only `omega_orgs/{org}/customers/{id}/projects`.
Browser rules deny that subtree. Server-side module/entitlement checks, bounded
snapshot size and transactional revisions guard saves. Pricing and accepted
order totals never come from the drawing. Quote requests accept published SKUs
only, stamp buyer identity, retain a submitted snapshot, and use one idempotent
order ID per project revision. Customer subscription checkout is still disabled
pending processor selection; owner-issued trials are explicit, audited and
expire within fourteen days, without charging or changing platform membership.

The public `customer-start.html?org=...` is a reusable website-button target.
Public configuration publishes only a usable storefront publishable key. It
never publishes staff credentials, customer records or payment-provider secrets.
The shared demo theme now covers the customer entry, account, editor and plant.
Scanner pairing uses a read-only authenticated description rather than logging
a deliberately nonexistent serial. Existing core financial-modeling debt is
unchanged; no new pricing model was moved to the browser.

## Site Finder workflow integration — September 21, 2026

Follow-up: the authenticated `/api/site-catalog` reads a tenant listing snapshot
from existing `toolData/{orgId}/tools` documents. Staff-only imports create
immutable version pages, verify their counts, then atomically switch the
manifest. No `sites` or `capacityAllocations` writes occur. The Crexi listings
tab paginates and searches all records, including ungeocoded listings; only
located records get pins. Census positions are labelled street-interpolated,
not rooftop. Direct Crexi links and snapshot dates remain visible. Supplied
HTTPS photo URLs render; missing images are explicitly labelled. No paid
imagery provider or live outbound Crexi feed has been configured. Staff tenant
preview now retains the requested workspace, with API authorization enforced.
No pricing or scoring logic was added to the browser.

Completed the interrupted Site Finder modules and connected the property
browser to energy score/hosting filters, workspace saves, selected battery
size, feeder holds, ownership/listing details, and estimator handoff.
Address lookup now opens the same canonical record as its saved card.
Unknown feeders remain unclaimable; property/market details remain visible.

Pricing and value-stack engines moved into `api/_lib/cost-model.js` and
`api/_lib/value-stack.js`. Score/load models live in `api/_lib/site-score.js`.
`api/site-score.js`, `api/price-site.js`, and `api/listings.js` authenticate,
scope the org, and check billing/access. Browser files collect and render;
they do not fall back to local financial/scoring calculations.

Saved sites use the existing `sites` collection and retain estimates and
selected size. Browser fallback is scoped by org/user and labelled. Holds
remain in `capacityAllocations`; rejected writes roll back optimistic state.
The legacy ledger's capacity guard remains client-side: simultaneous holds
are not a server-transactional capacity reservation. No rules, production
data, credentials, or deployment changed in this pass.

Configuration and live-Crexi requirements: `docs/sitefinder-server-config.md`.
Verification covers mocked authenticated endpoints, client batching and stale
responses, save isolation, hold rollback, pricing parity, and a fixture-only
desktop/mobile browser workflow. Live Crexi and live Firestore verification
remain environment-dependent.

## Site Finder: finished map, property card, product fit, host lease — September 22, 2026

The Cook County listing snapshot (3,677 rows) had 881 without a map
location: `scripts/prepare-site-catalog.js` kept only a Census batch
`Exact` match on a cleanly parsed address. `api/_lib/geocode-listings.js`
(shared by the prepare script and a staff `action:'geocode'` on
`api/site-catalog.js`) retries every unplaced row through several spellings
with the one-line geocoder, then places the remainder at the median of the
matched listings in its ZIP/city as `geocode.status:'approximate'`. The
catalogue validator accepts that status only with its accuracy note; the
manifest carries `located`, `approximate`, `unmatched`. In the browser an
approximate row takes the existing `approx` flags (no feeder, no hold, pin
fix on open). `tests/geocode-listings.test.js`, `tests/site-catalog.test.js`.

Product fit moved out of the page into `OmegaBessCatalog.fit` and changed
rule: fewest units first, then closest (a shortfall counts 1.5×). A 3 MWh
need is one 3.4 MWh container, not four cabinets. `scripts/test-catalog-fit.js`.

The card prints asking price, value, last sale, days on market, owner and
contact, with "pending API integration" for what the snapshot does not carry.

Lease pricing is server-side: `api/_lib/site-lease.js` (seed rate card) behind
`api/site-lease.js`, gated on the Site Finder entitlement, components hidden
from non-staff. `omega-site-lease.js` renders the host proposal. No rules,
production data, credentials or deployment changed; the live catalogue is
re-matched by pressing the button once as staff.

The listing catalogue finishes its own map: `api/logic-worker.js` (the
five-minute cron) runs one `finishMatching` pass per tick for the first
workspace whose catalogue is not marked `matchingDone`, so an import is
fully placed within the hour with nobody pressing anything. The host lease
rate card (v2) cites its published basis in `RATE_CARD.sources`.

ComEd retired the June hosting-capacity service (403 for everyone, the
Cloudflare worker included) and publishes `…_SEP2026`. The service is now
named once server-side in `api/_lib/comed-service.js`; the map reads it
through the same-origin `/comed-proxy` (`api/comed-proxy.js`), and the
worker's constant is updated for its own redeploy. The scheduled worker also
attributes each matched listing's circuit once (`api/_lib/circuit-attribution.js`,
`api/site-catalog.js` `attributeCircuits`), so `sort:'capacity'` and `minKw`
rank the whole catalogue on the server and the phone app's list is the
county's shortlist rather than the first hundred rows. A staff import still
strips circuits; only a server re-publish keeps them.


**Cost to us** is server-side: `api/project-cost.js` composes the build
(the `/api/price-site` path: same gate, org pricing and model), the host rent
(`api/_lib/site-lease.js`) and the asking price into buy-versus-lease
(`api/_lib/project-cost.js`); `omega-project-cost.js` only renders it. No
rules, data or deployment changed.

## Mission Control is the phone app — September 23, 2026

`/mission` installs as the app and opens on the Command Center.
`mission.webmanifest` is now scoped to `/mission` (the worker's scope, and
no longer wrapping every tenant page), starts on `?view=command` (the page
honours `?view=` for any screen it has; otherwise the last view on that
browser), and carries its own icon set, `icons/mission-*.png`, rendered by
`scripts/make-mission-icons.js` through `scripts/make-app-icons.js`, which is
now also a module (`build(src, size, {bg, inset, tint})`; the OMEGA icons are
byte-identical). `mission.html` loads `mission-push.js` (the one line
`docs/push-notifications.md` had left out) and hands it `token()`; a **Phone**
panel on the System view holds Install and Notifications (turn on, test to
this account, turn off), each honest about the device it is on. The worker's
notification tap lands on the Command Center with the new icon. Rendered at a
phone viewport with auth stubbed: the Command Center and the Phone panel,
no browser errors. Nothing on the desktop layout changed; the 2026-09-13 rule
(no tab strip on a phone, navigation is a sentence) stands.

## Mission Control on the phone: a bar, a sheet, and doors — September 23, 2026

From the installed app: "I can't access any of the stuff on the command
center." The 2026-09-13 rule had removed the seventeen-button strip under
700px and left navigation to a sentence, which moves well and discovers
nothing. Under 700px `mission.html` now has a fixed bottom bar (Home, Tasks,
Outbox, Calendar, More) with the rail's count pills mirrored by a
MutationObserver, a More sheet built from `#nav` on every open (one list, one
set of pills, a screen added to the rail appears without a second edit), and
Overview rows that open the screen they count (tasks, outbox, calendar,
system, people). The sticky talk bar sits above the bar; the caption still
measures the real talk bar. The sentence still works. Nothing above 700px
changed. Driven headless at a phone viewport: tab, sheet, door, no errors.

## Mission Control on the phone: every screen in one hand — September 23, 2026

Every one of the seventeen screens rendered at 390px with fixture data and
fixed where it failed. The rail row no longer shares the viewport's spare
height with the content (a void under the brand on every screen); views that
set their columns inline (calendar, board, open work) become one column
through `!important`; panels sized for the desktop grid take their natural
height; the talk bar is fixed above the tab bar (the old sticky rule lost to
`.main > .talkBar{position:relative}` and had never stuck); the Command
Center's three columns dissolve into one list in reading order: Overview,
Needs you, Conversation, the day, Quick commands, Feed, Messages,
Connections, Agent activity, with the window onto the core last instead of
first. Task rows wrap: title, reason, then DO / done / edit / dismiss as a
full-width row of 40px buttons; chips and panel buttons are 36–40px; rows
read at 15px; the brain shows the graph first. Header is sticky. Desktop unchanged.

---

---

## Battery Sizer — engineering design engine (2026-09-20)

Three ClearSky electrical-engineering workbooks were ported into omega-core:
*Electrical Engineering Design Calculator R3.0i*, *BESS Sizing Calculator
R2.3+* and *Payback Period Table Rev.0*.

### Why it exists

The Battery Sizer answered one question well — **how many kW and kWh does the
utility bill justify** — and then stopped. Nobody can order kW and kWh. The
questions that follow it are the ones the workbooks answer: how many
containers is that, how many converters, what transformer, what breaker, what
cable after derating, what is the fault current at the bus the gear is bolted
to, can the pack actually be recharged before the peak period comes round
again, and does it reach end of cycle life before the end of the analysis.

### Logic moved to `/api/` (per the IP-protection rule)

**None of this shipped to the browser.** Both new files are server-side from
the start:

| file | what it holds |
|---|---|
| `api/_lib/bess-design-engine.js` | the whole engine: capacity chain, converter count, charge-window feasibility, transformer selection, breaker/cable/busduct sizing with derating and voltage drop, IEC 60909 fault level, switchgear Icu, metering and protection CT sizing, solar string limits, the 20-year degradation/replacement lifecycle, scenario sensitivity, design checks, bill of quantities |
| `api/bess-design.js` | auth + the same tier gate as `api/bess-size.js` (`standard`+ tier, the `engineering` addon, or a `batterysizer` override), plus per-field range validation and two cross-field rules |

The standard-size tables (IEC 60076 kVA, breaker frames, busduct ampacity, CT
ratios, Icu steps, cable ampacity and mV/A/m) live in the engine, not in the
page. They are the product.

### Verification

The engine reproduces the R3.0i workbook cell for cell on its own example:

| figure | workbook | engine |
|---|---|---|
| capacity after DoD / after RTE | 4.4445 / 4.6088 MWh | 4.4445 / 4.6088 MWh |
| converter count | 8 × 135 kW | 8 × 135 kW |
| transformer duty → rating | 1,589 kVA → 1.6 MVA | 1,589 kVA → 1.6 MVA |
| primary current / breaker | 1,834 A → 2,500 A | 1,834 A → 2,500 A |
| AC cable after derating | 300 mm², 9 runs | 300 mm², 9 runs |
| full charge time | 9.4 h | 9.4 h |
| payback / discounted payback | 3.91 / 4.86 yr | 3.91 / 4.86 yr |
| NPV / IRR | 1,422,244 / 26.11% | 1,422,244 / 26.11% |

### Two places the port deliberately departs from the workbook

1. **The fault level is taken at the bus the gear sits on.** The workbook
   computes one fault figure and warns, in prose, when the busduct and
   switchgear sheets are pointed at a different voltage. For a step-up BESS
   that is not a footnote: the same transformer impedance referred to 0.4 kV
   and to 33 kV differs by the square of the turns ratio, so a figure taken at
   the wrong bus is two orders of magnitude out and still looks plausible. The
   engine computes the fault at the converter bus and at the system bus and
   reports both; the breaker, cable, busduct and CTs are checked against the
   one they are bolted to.

2. **Converter fault contribution is included.** A battery converter is a
   fault source, firmware-limited to a fixed multiple of rated current
   (default 1.2×). On the low-voltage bus it is not small, and LV switchgear
   sized on the grid contribution alone is under-rated. It is reported as its
   own column, not folded silently into the total.

A third, smaller correction: the workbook's *Payback Period Table Rev.0*
divides by round-trip efficiency where *R3.0i* takes its square root. The
square root is right — only the discharge half of the round trip is spent
getting energy to the meter — so the engine follows R3.0i.

### Surfaces

- `battery-sizer.html` — step 5, "Engineering design". **Pull from sizing**
  carries the recommended system across; the schedule invalidates itself when
  the sizing changes rather than sitting stale beside a new number.
- `editor.html` — a fifth tab, "Engineering", on `OmegaBessSizer`, between
  *Recommended Size* and *Hand Off*. Same engine, same endpoint.
- `tenants/cleancell/tenant.json` — `batterysizer` added to `requiredTools`
  so it is pinned on the Clean Cell dashboard. Visibility only; the gate is
  still the serverless function. Takes effect on the next
  `scripts/seed-omega-orgs.js --apply`.

### Open

- The workbook's *Hourly Dispatch (Off Grid)* sheet (520 rows of an 8760-style
  dispatch) was **not** ported. `api/_lib/battery-tool-engine.js` already
  simulates dispatch against real interval data, which is a better answer than
  a modelled day; porting the sheet would give the tool two dispatch engines
  that disagree.
- %Z, X/R, busduct impedance per metre and CT winding resistance are
  placeholders until equipment is selected, and every one of them moves the
  fault duty. The UI says so on every run; it is not a stamped drawing.
- Cable ampacities are the direct-burial table. Tray, conduit and free-air
  installations need their own table before the schedule is trustworthy for
  those methods; today they are approximated through the Ci derating factor.

---

## Battery sizing: one engine (2026-09-20)

### The finding

`battery-sizer.html` and the site-map editor's BESS Sizer both POST to
`/api/bess-size`. They sent different `mode` values, and the endpoint forked
on that into two entirely separate engines. On identical input:

| | battery-sizer | editor | gap |
|---|---|---|---|
| 12 bills — nameplate | 1,306 kWh | 1,726 kWh | 24% |
| 12 bills — payback | 3.85 yr | 6.47 yr | 68% |
| real 8760 — nameplate | 259 kWh | 539 kWh | **52%** |
| real 8760 — savings/yr | $21,302 | $34,871 | 39% |

The editor's answer is written to `S.billBessHint`, so it reaches pre-qual
and the proposal. The same site could be quoted two ways depending on which
screen it was sized from, and — since the design engine consumes whichever
sizer ran — two different bills of quantities: 3 containers against 6, a
250 A breaker against 400 A.

### Which logic was better, dimension by dimension

Neither engine was wholly right. This is what each one won:

| dimension | winner | why |
|---|---|---|
| load shape from bills | `battery-tool-engine` | builds a load duration curve from load factor and solves the achievable shave against it, and carries a P50 and a flat-top P90 shape; the other assumed one duration |
| interval dispatch | `battery-tool-engine` | hour-by-hour simulation carrying state of charge across the whole year |
| savings credited | tie | both bill the peak the meter ACTUALLY saw, not the shave the sweep asked for |
| ratchet | tie | both apply a trailing 11-month floor |
| time-of-use, subscription tariffs | `battery-tool-engine` | the other has neither |
| **nameplate conversion** | **workbook** | both browser engines were wrong — see below |
| **C-rate floor on capacity** | **workbook** | `bess-engine` applied it to the sweep, `battery-tool-engine` not at all |
| economics | `battery-tool-engine` | ITC, O&M, fade, escalation, discounting, IRR. `bess-engine` did `gross capex / savings` and nothing else |
| degradation / replacement | workbook | year-by-year state of health against a minimum, with the replacement booked |
| depth of discharge | `battery-tool-engine` | `bess-engine` read `window.BESS_DOD` in a file whose first line is `var window = {}`, so it could never resolve and the engine always ran at a hardcoded 95% |

### The nameplate bug

Both browser engines computed `nameplate = usable / DoD`. That skips the
**discharge half of the round trip**. Round-trip efficiency is the product of
both legs, so one leg is its square root, and the workbook's chain is:

```
nameplate = usable / DoD / sqrt(RTE) / otherEfficiency
```

At 88% RTE the omitted term is 1/sqrt(0.88) = 1.066 — the pack was under-sized
and under-priced by 6.6%. Small enough to read as rounding, large enough to
under-price every project the tool has ever priced. `$/kWh` is quoted against
nameplate, so the error lands directly on capex.

### What was built

- **`api/_lib/bess-capacity.js`** — the chain, the C-rate floor and container
  quantisation, in one place. The design engine and the sizing engine both
  call it, so the sizer and the equipment schedule cannot disagree about what
  "nameplate" means. Reproduces R3.0i cell for cell (4.4445 / 4.6088 MWh).
- **`api/_lib/bess-size-adapter.js`** — translates the editor's request into
  the shared engine's vocabulary and the answer back into the result shape the
  editor's four tabs already read. A translation, not a second model: every
  field is a rename, a unit change or a restatement.
- **`api/bess-size.js`** — both editor modes now run `battery-tool-engine`.
- **`api/_lib/bess-engine.js`** — retired, with a header saying so. Kept
  because its 29 tests are the behavioural reference the replacement had to
  match, and because a project quoted before this date was sized there.

### Two other defects found and fixed on the way

1. **"Nothing pencils" recommended a token system.** On a flat demand tariff
   the return per dollar is constant across most of the sweep, so when it sits
   below the hurdle every size is equally unviable and NPV just approaches
   zero from below as the battery approaches nothing. Ranking by NPV returned
   17 kW; ranking by payback returned much the same. Neither is an answer.
   When no size clears the hurdle the engine now reports the DEEPEST size that
   still holds the best available return, beside the banner saying none of
   them pay back. The render-contract test was silently exercising this: its
   recommendation went from 5.5 kW to 820 kW.
2. **`breakEven()` derived a second, lower nameplate** than the one the
   economics were priced against, so the break-even installed cost came out
   optimistic. It reads the priced figure now.

### What this changes for people already using the editor

| | before | now |
|---|---|---|
| power | 641 kW | 516 kW |
| nameplate | 1,686 kWh | 1,223 kWh |
| installed | $758,579 | $550,485 |
| payback | 6.28 yr, gross | 3.65 yr, net of ITC |

The direction is favourable because the ITC was previously ignored, so the
editor UNDERSTATED returns. Sizes fall because the hardcoded 95% depth of
discharge is gone. **Any quote produced from the editor before this date used
the old engine and will not reproduce.**

The editor's tariff form now carries DoD, round-trip, ITC, O&M, term and
discount rate. They were hidden defaults; an assumption that moves payback by
three years is not a default.

### Still open

- Four browser-side sizers remain in `editor.html` — the Solar→BESS sizer
  (`ceThruSizerCalc`), the 8760 bill-import shave (`shaveKw*3/BESS_DERATE`,
  a flat 3-hour event assumption) and `shaveAnalysis`. All compute in the
  browser, all write `S.billBessHint`, so all reach the proposal without
  passing through the shared engine. That is both an accuracy gap and a
  violation of the IP rule in CLAUDE.md. They should move to `/api/`.
- `touSpread` on the editor's tariff form is carried but not yet priced; the
  shared engine prices time-of-use per month from parsed bill data, which the
  editor does not supply.

---

## Sizing reaches the marketplace, and units (2026-09-20)

### Every surface that sizes from energy usage

| surface | before | now |
|---|---|---|
| `battery-sizer.html` | shared engine | shared engine |
| `editor.html` BESS Sizer | its own engine | shared engine |
| `portals/finance/battery-sizer.html` | **whole engine inline, in the browser** | redirect to the canonical tool |
| `editor.html` bill-import 8760 shave | `BESS_DERATE`, a third derate | corrected derate, flagged as an estimate |
| `editor.html` `shaveAnalysis` | same | same |
| `site-optimizer.html` | **already correct** | unchanged |

`site-optimizer.html` was checked and left alone deliberately. It splits
round-trip efficiency correctly across both legs (`out = min(kW, soc*√RTE)`,
`soc -= out/√RTE`) and its objective — co-optimising storage, solar and EV
against three value streams — is a different question from peak shaving.
Forcing it onto the shaving engine would lose function and gain nothing.

### The finance portal's sizer

`portals/finance/battery-sizer.html` was a copy of the root tool taken before
the engine moved server-side, and `vercel.json` served it on
`finance.csebuilders.com` and `financing.csebuilders.com`. It carried the
whole engine inline — load duration curve, dispatch, sweep, economics — so the
logic shipped to every browser that opened it, and it still computed
`nameplate = usable / DoD`, under-sizing by ~6.6% against the canonical tool
on the same bills. A finance partner and a developer looking at the same meter
got different numbers, on two customer-facing hostnames.

Nothing in it was finance-specific. The four host rewrites are removed — the
default route already resolves `/battery-sizer` on every host — and the file is
a redirect that carries the query string through.

### The editor's derate constant

`BESS_DERATE` was `DoD × RTE` = 0.836. Round-trip efficiency is the product of
both legs, so the discharge leg alone is its square root; applying the whole
round trip charged the losses twice and **over-sized** by ~6.6% — the opposite
of the engines' error. Depth of discharge also drops 0.95 → 0.90 to match the
shared default. The two corrections nearly cancel (0.836 → 0.844, ~1%), so this
is a consistency fix rather than a repricing. It matters because these
constants feed the bill importer's quick estimates, which write into the
project alongside results from the shared engine.

### kW and MW

`api/_lib/bess-units.js` normalises at the boundary. The engine only ever sees
kW and kWh; the caller states a unit and the answer echoes it back.

- `/api/bess-size` takes `unit: 'kw' | 'mw'` and scales **measured site data
  only**. Rates are never scaled — a demand charge is quoted per kW at every
  site size, so scaling it alongside the load turns $18.50/kW-mo into
  $18,500/MW-mo and the savings with it.
- `/api/bess-design` takes kW aliases (`loadKw`, `unitKwh`, `pcsUnitKw`,
  `chargeGridKw`, `chargeOtherKw`). The unit is in the field **name**, not a
  flag: a flag that changes what `loadMw` means leaves the field still called
  `Mw` while holding kW. Sending both forms of one quantity is refused.
- `battery-sizer.html` has an input scale and a display scale. Different
  concerns: the first is accuracy (pasting MW into a kW field is a 1000× error
  that computes happily and looks reasonable), the second is presentation.

### The sizing record

`omega-bess-result.js` is the shape a sizing run leaves behind. Written by both
sizers onto `projects/{id}.bessSizing`; read by `financing.html` and by the two
deal-room paths.

It is a **record, not a model** — every field comes from an `/api/` response,
and the only arithmetic is unit conversion and multiplying a percentage out.
Anything else would be a way to smuggle a second opinion into the browser.

It carries its **basis**. A megawatt figure alone tells a capital partner
nothing about whether it came from a year of interval data or one bill and an
assumption, and those underwrite differently. Every record states the engine,
the kind of data, the number of months, and a grade — `measured`,
`twelve bills`, `partial year`, `single bill` — which the consumers print
beside the figure rather than under a tooltip.

| consumer | what it takes |
|---|---|
| `financing.html` | financed amount, annual throughput, year-1 savings, ITC % and amount, term in months, a scope line stating the basis — and a banner that warns when the grade is soft. Never overwrites a field the person has already filled, and fills nothing it cannot know (no legal entity, industry or address). |
| `api/dealroom-refer.js` | project → marketplace. Fills `mw`, `mwh` and `capexUsd` only when nobody typed them, so a project sized in the tool does not reach the market as 0 MW. |
| `api/dealroom-open.js` | deal → marketplace. The record lives on the project, so this follows `projectId` rather than looking on the deal; a deal with no project named simply carries no sizing. |

### Still open

- `ceThruSizerCalc` (Solar → BESS) sizes from generation rather than usage, so
  it is a different question and was not migrated. It still computes in the
  browser.
- `touSpread` on the editor's tariff form is carried but not priced.

---

## Accuracy pass on the sizing engine (2026-09-20)

Four findings, each measured before it was changed.

### 1. The C-rate floor priced a pack it refused to use

Adding the floor created a case the engine had never had: when the floor
binds, the pack you must buy holds more energy than the duty asked for. The
engine kept dispatching with the requested figure while pricing the
floor-sized pack — **69% more battery than it credited**, on every
short-duration candidate.

A 409 kW / 1-hour request at 0.5C forces an 818 kWh pack, which delivers
~691 kWh, i.e. 1.69 hours. The engine now sizes the pack from the request and
then dispatches with what *that pack* delivers. Energy-limited candidates are
unaffected — the chain and its inverse round-trip. On the reference profile
this moved the recommendation from 2 h to 1 h, correctly: the 1-hour system
gets 1.69 h of real energy for the price of its floor pack.

`effDur` and `cRateForced` are reported so the buyer can see they are paying
for duration they did not ask for.

### 2. Degradation was scaled off savings, not measured against the load

`econ` applied `(1-fade)^(y-1)` to **savings**. Capacity fades; savings come
from shave *depth*, and the load duration curve is concave, so the first kWh
lost costs far less depth than the last. Measured on the reference profile:

| state of health | linear model | actually earns |
|---|---|---|
| 95% | 95.0% | 99.8% |
| 85% | 85.0% | 98.2% |
| 70% | 70.0% | 98.1% |

Year-eight savings were understated by 13%, end-of-life by 29% — always in
the conservative direction, which is why it never looked wrong.

The engine now measures the curve by **re-solving the shave at each state of
health**, samples it on SOH (not on year, so a replacement can reset it),
re-prices the whole sweep with it and re-picks — iterating until the pick
stops moving, because a size with energy headroom fades more gently and
should be allowed to win on that. The distinction is real: on a bill-sized
system with headroom the year-20 retention is 88%, on an energy-limited
4-hour interval-sized system it is 75%. The linear model could not tell them
apart.

### 3. No battery replacement was ever booked

The design engine books one; the sizer did not. A 20-year NPV with no
replacement tells a funder the cells are free after year ten. At 2%/yr a pack
crosses 70% in year 18; at 4%/yr it needs two replacements inside the term.

Replacement is charged against **nameplate and the energy side only** —
replacing cells is not rebuilding the plant, so the converters, pad,
switchgear and interconnection are not bought again — and the ITC is not
assumed to be available a second time. `minSoh` and `replKwh` are on the form.
On the reference 20-year case this took NPV from $843,982 to $685,563.

### 4. The integrator was the slowest and least accurate part of the engine

`energyAbove` was a 1,200-slice midpoint sum carrying up to **0.06% of
quadrature error at shallow shaves** — exactly where a demand charge is most
sensitive. The curve `p(x) = pmin + (ppk-pmin)(1-x)^k` has a closed form:

```
u   = (T - pmin) / (ppk - pmin)
x_T = 1 - u^(1/k)
A   = (pmin - T)*x_T + (ppk - pmin)*(1 - u^((k+1)/k)) / (k+1)
```

Checked against a four-million-slice integration across k from 0.05 to 60 and
every threshold from base to peak: agrees to **3×10⁻⁷%**, and is ~4,700×
faster. That speed is what makes re-solving the shave at twenty states of
health affordable in the first place.

A 20-year, four-duration bill run went from **6,871 ms to 177 ms**; a
35,040-point interval year with the measured fade curve runs in 621 ms.

### Net effect

The first three corrections pull in different directions and do not cancel:
crediting the floor pack and measuring degradation both raise returns,
booking the replacement lowers them. The engine is more accurate in both
directions rather than uniformly more optimistic — and it is now fast enough
that the accurate method is the affordable one.

---

## Tariff engine (2026-09-20)

### The gap this closes

Benchmarked against EnergyToolbase, whose moat is precise tariff modelling.
OMEGA valued **every shaved kW at one `$/kW-mo`**. Almost no commercial
schedule works that way. A typical C&I tariff bills:

- a **facility** (non-coincident) demand charge on the month's highest kW,
- an **on-peak** demand charge on the highest kW *during* its window,
- sometimes a part-peak charge on a third window,
- energy at a different price in each window,
- all of it seasonal,
- and a ratchet on some components and not others.

Those are different determinants, and a battery cannot shave them all at
once — shaving the 4pm coincident peak and the 11am facility peak are
different dispatches worth different money.

**Measured, on a summer-only demand charge** ($6.10/kW all year + $28.10/kW
on-peak, Jun–Sep), for the same 250 kW battery:

| how the flat rate was chosen | claims | error |
|---|---|---|
| read off a July bill | $102,600 | **+54%** |
| read off a January bill | $18,300 | **−73%** |
| a correct 12-month blend | $46,400 | **−31%** |
| exact, billed per determinant | **$66,825** | — |

Even the *right* blended rate is 31% out, because the battery earns the
summer rate on the summer peak and the blend averages it across months where
it earns less. Run through the sizing engine end to end, the flat model
overstated annual savings by 32% and payback by 28%.

That is larger than every other correction in this codebase combined.

### `api/_lib/bess-tariff.js`

Exact, line-item billing from either an interval profile or month
aggregates. Every figure in the tests is hand-computed and written out.

**The schema is OpenEI URDB's, deliberately.** URDB is public, free and
carries thousands of US tariffs; building to anything else would mean
writing an importer later and getting the edge cases wrong. A URDB record
drops in essentially as-is — which is the answer to the one thing ETB has
that we do not, a rate library.

Handles: tiered energy and demand (cumulative, with the marginal rate
reported — what a battery actually saves on the margin), 12×24 weekday and
weekend period schedules, seasonal facility charges via `flatdemandmonths`,
coincident TOU demand, ratchets on the trailing 11 months, fixed charges,
per-kWh riders and tax.

A flat rate is expressed in the same schema and reproduces the old
arithmetic exactly, so there is one billing path rather than two.

### Wired in

`/api/bess-size` takes an optional `tariff`, bounded before the engine sees
it (periods, tiers, schedule shape, rate ranges — a negative rate is a
sell-back price this engine does not model, and a rate above $1,000 is a
misplaced decimal). With no tariff the engine is byte-identical to before.

`battery-sizer.html` gains a third rate mode. It takes pasted URDB JSON and
**reads back a plain-English summary of what it understood** — grouped by
season, with non-contiguous windows described as such, because an off-peak
period is usually the night *plus* the evening and printing "0:00–24:00" for
it says the opposite of the truth.

### Honest limits

- **A monthly bill cannot carry a coincident demand figure.** On the Utility
  bills tab only the facility determinant is priced, and the summary says so
  rather than quietly understating what a well-targeted battery is worth.
  Interval data prices everything.
- **The dispatch is not yet tariff-aware.** It still shaves the monthly
  maximum. Pricing is now exact; *targeting* the highest-value determinant is
  the next step and is where the remaining value sits.
- **No rate library.** The schema makes URDB import a mapping rather than a
  rewrite, but the import is not built. Pasting a schedule is manual today.
- The template button ships a **shape, not a real schedule** — every number
  is a placeholder. Shipping a real utility's rates would be shipping numbers
  that go stale silently.

### Also fixed

`ES_TAX = 0.0635` was hardcoded in the shared engine — a Massachusetts
utility tax applied to every site in the country, including the ones in
California. It is an input now, defaulting to zero.

Zero-rate demand periods no longer emit a `$0.00` line. That was not
cosmetic: a caller reading the first demand line got the period that never
moves, so a battery shaving the window that *is* billed looked like it
achieved nothing.

---

## BESS Pro Forma 2.0: the investor model moves to the server (2026-09-24)

The old `proforma.html` was NextNRG's legacy EV-charging calculator copied into
core: every figure computed in the browser, no income tax, the ITC and a lump
of MACRS subtracted from capex at year zero, degradation computed and never
applied, a fixed 10-year horizon, and tenant names in a core file. Replaced.

**Moved to `/api/` (CLAUDE.md IP rule):** ITC basis and the §48E rate build,
MACRS and bonus, state and federal tax, debt sizing, IRR/NPV/payback, levelized
price, LCOE — `api/_lib/proforma-engine.js` behind `POST /api/proforma`
(`context | size | model`, gated on the `proforma` tool). The page renders what
the API returns; `proforma-logic.js` lays out the investor deck (PDF) in the
producing tenant's brand and computes nothing.

**Method.** The investor one-pagers the deck is modelled on were NREL SAM
single-owner runs; the engine follows SAM's method, and
`scripts/tests/tproformaengine.js` reproduces the published Topanga and
Sunnyside figures to the dollar (ITC, basis, year-1 distribution) and to the
basis point (IRR, IRR build).

**Sizing** is the unified engine merged in the same release
(`battery-tool-engine.js` via `api/_lib/proforma-sizing.js`). `econ()` now also
returns the year-by-year schedule it already computed; sweep rows drop it so
`/api/bess-size` responses are byte-identical. Its request validation moved to
`api/_lib/bess-size-validate.js`, shared by both endpoints.

**Follow-up (same branch family):** dashboard styling, PowerPoint export,
server-side site lookups (energy community, PVWatts, URDB) and
`docs/PROFORMA.md`.


## Packaging Phase 0 — September 26, 2026

L2 closeout is already on main via PR #133; no second merge was performed.
`omega-caps.js` takes verification from the same Firebase user as the email,
requires literal true plus the current staff domain on all three fallback
paths, and clears stale add-ons before resolving another account. An existing
billing record wins. Server authorization continues to use `caller.staff`.
New signup trials default to and cannot exceed 14 days; repeat signup does
not rewrite billing. Phase 4 still owns approval-started trials and billing.
No pricing/modeling engine is changed or moved by this phase; existing engine
debt above is outside this authentication-only editor edit. No tenant data,
QuickBooks records, rules or production deployment changed.

## Packaging Track A — September 26, 2026

The shared `omega-newproject.js` now presents seven project cards. Solar +
Storage expands to existing `der` + `bess` siteScopes. Existing scope keys
and primary-type precedence remain stable; Building is additive. No saved
project is migrated. The editor recognises Building for its existing project
type selector. This is project metadata, not a new entitlement or engine.

The existing OmegaRibbonIcons owner converts glyphs to a common SVG stroke
family. OmegaShelf keeps the named duplicate tools hidden after late
injection, and retires only the BESS Config and Viability ribbon launchers.
`_openPadConfig` (equipment placement/configuration) and every draw function
remain intact. No pricing, scoring, eligibility or finance engine changes
were made; the existing browser-engine debt listed above remains.

Workspace filtering and the catalog-based package gates remain Phase 3.
Checks render the real shared dialog and isolated real ribbon owners with
legacy standard/deluxe billing fixtures; they do not simulate future
Lite/Field module entitlements or claim a full Maps/authenticated editor run.


## Packaging Phase 2 — September 26, 2026

The canonical editor keeps every drawing implementation. The shared server
catalog now drives packaged command visibility, direct launchers, File/Output,
Summary Cost, Ctrl+K/Jarvis and late controls. Customer Editor Lite receives an
authorized drawing projection instead of bypassing caps by query parameter.
AI Render belongs only to Plan Sets & CAD. Existing tier behavior stays on
unpackaged records; read failures no longer stand in for legacy billing.

Server producers use `api/_lib/package-access.js`; Grid Atlas and validation
submission now require Firebase authentication. No financial/scoring engine
was moved in this phase: the browser-engine debt above remains a release
prerequisite, not a solved security claim. See
`docs/PACKAGING-PHASE-2-VALIDATION.md` for coverage and exact test limitations.


## Packaging Phase 3 — September 26, 2026

The packaged editor now derives command attributes and MODULE_GRANTS from the
server catalog, prunes empty containers, renumbers captions and provides seven
project workspaces with a per-user All tools choice. The shared module gallery
uses server feature/price projections; subscription checkout remains Phase 5.
Staff-only presentation previews do not write billing or impersonate a tenant.
Catalog metadata keeps shared draw tools out of gated Compute/Estimate
containers. Fleet O&M and O&M Lifecycle now correctly belong to Operations;
no second command ownership table was introduced.

The full canonical HTML browser run exposed an existing Recent Projects loop:
a successfully loaded empty array was mistaken for a missing result, causing
an endless promise/refetch loop on a new account. Empty results now render the
existing empty state. No draw implementation was removed. Result-rail changes
only reorder existing displayed values and add an action for an empty project;
no financial/scoring engine changed or moved. The engine debt above remains.

Legacy layout modes remain for unpackaged records; packaged project focus
cannot override module access. The dry-run backfill requires captured current
tool access and flags grants outside the sold catalog, rather than deleting or
automatically converting them. See docs/PACKAGING-PHASE-3-VALIDATION.md.


## Packaging Phase 5 — September 26, 2026

No `editor.html` edit. The shared + Modules gallery (`omega-package-menu.js`)
gained the subscribe control: a quote, a pay-first change invoice or an
immediate $0 activation, all from `POST /api/plan-change`; the browser
displays server strings and grants nothing. The tools appear when the
server projection says so. "Your plan" in the tenant record uses the same
control. No draw implementation was touched and no financial engine moved;
the proration and change math lives in `api/_lib/plan-change.js` and
`api/_lib/package-billing.js`. What a tenant bought (`billing.subscription`)
is now separate from what is switched on (`billing.modules`), so a late
payment never rewrites the package. The browser-engine debt above remains.
See docs/PACKAGING-PHASE-5-VALIDATION.md.


## Packaging Phase 6 — September 26, 2026

No `editor.html` edit. The Subscription Proposal is a new root tool page on
the Pro Forma pattern with a companion `subscription-proposal-logic.js`
that only draws; every figure comes from `POST /api/subscription-proposal`
on `api/_lib/subscription-proposal.js` and the price book. `brandOf` moved
out of `api/proforma.js` into `api/_lib/deck-brand.js` so the two decks
share one brand rule (the Pro Forma keeps `_gate.brandOf`). `start.html`
gained the discovery step and a proposal prefill; `api/tenant-signup.js`
stores the answers and accepts a keyed proposal. No draw implementation was
touched and no financial engine moved; the browser-engine debt above
remains. See docs/PACKAGING-PHASE-6-VALIDATION.md.


## Packaging Phase 7 — September 26, 2026

No `editor.html` edit. `omega-usage.js` is a new shared runtime file; the EV
cost workbook, the closeout and Site Finder gate their export through
`POST /api/usage` before producing, and the RFQ endpoint counts a bill of
materials server-side. All counting, allowance, overage and review math is
in `api/_lib/usage.js`; the browser draws the server’s badge. No draw
implementation was touched and no financial engine moved; the
browser-engine debt above remains. See docs/PACKAGING-PHASE-7-VALIDATION.md.

## Packaging Phase 8 — September 26, 2026

No `editor.html` edit. Omega Logic follows the package: `api/_lib/logic-access.js`
judges a packaged tenant by `modules[]` and the live grant
(`package-access.live`, lifted out of the editor projection so both read one
rule), and every Logic endpoint names the part it serves. The office chrome
(`omega-logic-theme.js`), the desktop dashboard, the Omega Logic app and
`logic-settings.html` draw only the parts held; the sandboxes were rebuilt and
the PDF guides retaken because those screens changed. Nothing moved between
browser and server; the browser-engine debt above remains. See
docs/PACKAGING-PHASE-8-VALIDATION.md and docs/PACKAGING-RELEASE-CHECKLIST.md.

## Packaging Phase 9 — September 26, 2026

No `editor.html` edit, no page changed. The bench (`api/mes-scan.js`), the
test rig (`api/mes-test-result.js`) and hold/release (`api/plant-control.js`)
run `logic-access.requirePartIfPackaged(org, 'plant')`; `firestore.rules`
compares the sign-in email lower-cased in the four team blocks,
`termsAcceptances` and `isAdmin()`; `omega-auth-errors.js` names the
preview hostname when a sign-in is refused for an unauthorised domain. See
docs/PACKAGING-PHASE-9-VALIDATION.md.

## Loading screen — September 26, 2026

`editor.html` (and 42 other signed-in pages): `<script src="/omega-splash.js?v=1">`
first in `<head>`, the OMEGA mark until the page is known and again on
leaving; the editor has no `omega-tenant.js`, so its splash ends at load
+ 400 ms or the 4 s cap. See docs/LOADING-SCREEN.md.

## Ribbon icons — September 26, 2026

`editor.html`: the ribbon's icon module (`OmegaRibbonIcons`, the light
restyle that turns every text glyph into an SVG line icon) drew a generic
four-box placeholder for any button its ten loose regexes did not match —
about ninety of them (Trace Boundary, Add Exclusion, the interconnection
modes, Place Substation, Supply Link, Move System, Load Screen, Land Lease,
the stencils, the equipment…). `omega-ribbon-icons.js` (new, ES5, UMD) is
the one icon set: a hand-drawn 24×24 stroke glyph per button label, in
the ribbon's line style, with the regex tier kept as the second chance;
the module loads it first and marks a button it does not know
(`data-icon-fallback`). `scripts/tests/tribbonicons.js` (in `npm test`)
reads every ribbon label out of `editor.html` and fails if one falls back.
Tommy, 2026-09-26: "we had logos for this earlier and they were fine —
just make them match your new style."

## Packaging Phase 10A — September 26, 2026

No `editor.html` edit. `start.html` gains *Pay and start now* and the pay
step (QuickBooks' card page, "I've paid"); `login.html` sends a new company
to signup and the price list; `offerings.html` and `api/offerings.js` are
new (the public price list); `omega-tenant.js`'s billing bar gains "I've
paid". `api/_lib/packaging-mode.js` is the one sandbox-or-live rule; the
engine, item sync, QuickBooks guard, price book, signup, runner and the two
scripts read it. See docs/PACKAGING-PHASE-10A-VALIDATION.md and
docs/PAYMENTS-BROWSER-SETUP.md.

## Editor chrome theme — September 26, 2026

`editor.html`: after the ribbon went light, "make the outside parts match
our theme a little more, easier on the eyes" (Tommy). One token set in
`<style id="omega-ui-theme">` now carries both schemes: the graphite values
stay the `:root` default, the ribbon's light values (`--bg #F5F4F0`,
`--panel #FFFFFF`, `--surface #EEF1F3`, `--border #D7DFE6`, `--text
#16202B`, `--sub #526273`, `--accent #2B5FA8`, `--hl-dim #E6EEF9`, `--icon
#526273`, `--navy #FFFFFF`, `--blue #E6EEF9`) apply under
`prefers-color-scheme: light` for `html:not([data-omega-theme="dark"])` and
again under `html[data-omega-theme="light"]`; new relation tokens `--scrim`,
`--hover`, `--hover-strong`, `--inset`, `--hairline`, `--shadow`,
`--grid-dot`, `--ok/--warn/--bad/--on-status` have both values.
`OmegaUI.theme('auto'|'light'|'dark')` persists `data-omega-theme` exactly
as the accent is persisted; the command palette gains Theme: Auto / Light /
Dark. The ribbon's scoped light block collapsed to
`#tb,#ribbon{background:var(--navy)}`. About 2,170 lines were retokenised
by `scripts/_lib/editor-theme-retoken.py` (style blocks, inline panel
markup, the JS dialog builders and every full-screen scrim → `var(--scrim)`);
the File menu, hamburger items, side panels, legend, canvas furniture,
bars, modals, compass, diagnostics, address chip, site panel, meters, SOS,
ARR and Project Intelligence read tokens; coloured headings tuned for a
dark ground read `--accent-2/--green/--amber/--purple`; dark `--gold` is
`#5CA6DF` (5.9:1 on `--panel`). Left as data: draw swatches, status chips,
gradient buttons, the SLD paper sheet, chart and canvas paints, exported
HTML/PDF documents. No id, class or behaviour changed; `omega-package-menu.js`
honours the switch. Tests: `scripts/tests/teditortheme.js` (npm test),
`scripts/render-editor-theme.js` (check:pages; screenshots in
`docs/screenshots/editor-theme/`). Design and what is not done:
`docs/EDITOR-THEME.md`.

## Projects list — September 27, 2026

`editor.html`: the Projects modal (File → Open Projects…) loses its All /
BTM / FOM tabs and lists every project, and each row names what kind of
project it is — BESS, DCFC, L2, Solar, DER, Data center, Building — where
it used to wear the BESS wizard's market (every save writes one, BTM by
default, so a Level 2 job read "BTM"). Tommy: "we dont need BTM or FOM just
show all the projects … but they should tell what kind of project they are
i.e bess L2 DCFC etc". `_projKinds(p)` is the one rule: what the record
declared (`type`; the New Project dialog's `siteScopes` while they still
include that type; the EV wizard's `L2` / `EVSE`), then what is on its
plan, read by the editor's own collectors — `evChargerTotals`,
`_findBessPads` and `derTotals` now take a saved record, and with no
argument read the live drawing exactly as before. Nothing declared and
nothing placed is no label. The labels are `OmegaProjectTypes`' (a `short`
on each type; `norm()` and `short()` exposed). Search matches a kind, and
Home → Recent wears the same labels. Then "remove the BTM/FOM market field
from new project too": the editor's own New Project dialog drops its Market
select (`np-market`) and creates the project without a `wizMode`, so the
BESS wizard's market is unconfirmed and asked when that wizard runs, as for
a project created anywhere else. `wizMode` is still saved by the editor and
still restores the BESS wizard's market. Tests:
`scripts/tests/tprojectkinds.js` (npm test); `teditortheme.js` records the
three tab ids and `np-market` as retired.

## Site Map shows how the workspace pays — September 27, 2026

"You need to make sure the editor is linked to how a tenant pays and what
their modules are" (Tommy). `editor.html` gains one script include
(`/omega-editor-plan.js`, after `/omega-package-menu.js`) and one mount,
`<span id="omega-plan" hidden>` in `#portal-nav`. No other editor edit.
`omega-editor-plan.js` paints a plan chip on the `omega:package` /
`omega:tier` events `omega-caps.js` already sends: the plan (· Read-only or
· Payment due), a popover with the modules in Site Map and elsewhere (the
`/api/offerings` `editor` flag), the monthly figure and next invoice from
`GET /api/plan-change` (any failure shows the plan without figures),
changes in progress, the read-only notice with its pay link and *I've paid*
(reconcile-now, then the package is re-fetched and re-applied), and links
to `/workspace#billing` and `#modules` in a new tab. A legacy plan's modules
are `OmegaWorkspaceHub.moduleState` on the tier `OmegaWorkspaceHub.editorCtx`
names (the one legacy rule the workspace's Modules page reads; see the
merge below); `omega-tools.js` and
`omega-workspace-hub.js` load only when the popover first opens.
`omega-tenant.js` is still never loaded. The tier names and the read-only
command list are copies of `omega-tenant.js` and `M.readOnlyRibbon()`;
`scripts/tests/teditorplan.js` fails if either drifts.

`omega-caps.js`: a failed billing read or package fetch leaves the plan
"unchecked" — navigation and read-only commands stay, producing controls
are hidden (never greyed), the Ladder tab opens the chip's popover with
Retry, and `OmegaCaps.retry()` re-checks without a reload. The
`GOVERNED`/`governs`/`editorCan` block is unchanged by this (since the
merge below it is compatibility only: the Modules page asks
`OmegaCaps.canWith` through `editorCtx`).

`omega-editor-gate.js`: a failed check shows its own message with Retry
instead of "not on this plan"; the real refusal keeps "not on this plan"
and adds "See modules ›". A legacy `billing.toolAccess` array without
`editor` now refuses (absent = whatever the plan includes); a missing
`omega_orgs` record still fails open. Not built: the chip in Editor Lite
(it hides `#portal-nav`). Tests: `scripts/tests/teditorplan.js` (npm test),
`scripts/render-editor-plan.js` (check:pages).

## Merging main (#172–#188) into the modules batch (#190) — September 27, 2026

Main's editor plan re-read, legacy "Add to plan", renamed modules, Stripe
rail, price book page, signup shop and new-project panel met this batch's
one card, one menu and tools marketplace. Every feature of both is kept;
where they overlapped:

- **Marketplace: the tools catalogue** (Tommy's later ask). Main's store
  paragraphs and its legacy "Add to plan" in the store are not ported;
  shared-library work main did for other pages stays. A locked tool
  names its module and links to `/workspace#module-<key>`.
- **Module surfaces keep this batch's words and its one card rule**
  (`OmegaWorkspaceHub.moduleCard`); main's legacy purchase is a STATE and
  a PATH inside it. A legacy module not held says **Opt in**; the one menu
  asks `plan-change` `addon-quote` and either sells it by card ("Opt in
  and pay", or "Turn it on"; `addon-buy`, its own QuickBooks invoice) or,
  where it is not exact or card payments are not open, records the request
  ("Request opt-in"; `addons.gate` now answers `request: true` for a closed
  engine too, so a legacy Opt in never dead-ends with the flags off). A
  purchase waiting reads *Waiting for payment* with Pay and Cancel request
  (`addon-cancel {addOnId}`); a card add-on on reads Live with **Opt out**,
  which is NEW server code: `addon-cancel {remove}` (`addons.stop`, dry run
  first) stops it at the end of the month paid for through
  `addOns.ending`, the billing day leaves it out of the renewal and takes
  its grants back, and `withdraw-addon-cancel` keeps it. The recorded
  opt-out refuses a card add-on; the recorded opt-in counts live add-ons
  as held. Main's `addOnControl` is the same legacy path. Never "Add to
  plan", "Ask ClearSky to include it", "Pay $X now" or "Subscribe" on a
  module surface.
- **ONE legacy editor rule.** Main's `legacyGates` measurement (read off
  the real editor, `render-legacy-gates.js`, `tlegacygates.js`) is the
  judge (`moduleEditor` asks `ctx.canCap`); this batch's `editorCtx` is the
  ONE mirror of the tier Site Map runs that feeds it, made pure over
  `OmegaCaps.canWith` and returning `canCap`; `capsFor` is its no-person
  alias and `legacyCtx` builds the whole legacy ctx once. The m.caps /
  `editorCan` counting is retired as the judge (`editorCan` stays for
  compatibility). Omega Design stays always held. The workspace, the
  marketplace, the editor's plan chip, the admin Package tab and the
  server's add-on check all ask it; the tests were re-baselined to it
  (Standard holds Omega Design, Omega EV and Omega Permits and is Partly on
  nine), not bent back to the old rule.
- **Billing rail words follow `payWith`** (`billing-driver`: Stripe or
  QuickBooks) wherever this batch had written QuickBooks as the pay page;
  an add-on's pay button reads the add-on's own `payWith`, always
  QuickBooks (`addons.RAIL`), never the package's.
- **Module names follow main's catalog** (Omega Design, Omega Grid, Omega
  Intel, Logic Office, …) in this batch's copy, tests and fixtures ("Omega
  Design stays.", "Omega Design is always included"); keys are unchanged
  and a stored request keeps the name it was written with.
- **The module cards live on the Modules page, not the home** (main,
  Tommy's ask); the page groups them as main does (Your modules, then the
  rest) with this batch's card rule on each.
- **`omega-caps.js`**: main's read / commit / refresh / watchPlan and
  `pendingPackage(loading)` carry this batch's unchecked view
  (`unverifiedPackage`: pending, not loading, viewing stays and producing
  waits) and `retry()` rebuilt on `read()`; one `failedView` tells a 403
  refusal from an unchecked plan. After a retry the editor's gating block
  re-applies `OmegaCaps.tier()` (the answer), which replaces this batch's
  `_retried` pin.
- **The plan chip rides on main's re-check**: *I've paid* re-reads the
  plan through `OmegaCaps.refresh` (never through the locked state), and
  the access deadline has ONE clock, `OmegaCaps.watchPlan` (the server is
  asked first; the editor closes on its own clock only when the server
  cannot answer): the chip only arms it for the package on screen. A 403
  reads "No access · Refused" in the server's words. Its pay links read
  "Pay in " + the rail the server names (`payWith`). The chip, the admin
  Package tab and the server's add-on check (`addons.judge`) build their
  legacy ctx with `OmegaWorkspaceHub.legacyCtx`, as the workspace and the
  marketplace do; `admin/tenant.html` loads `omega-caps.js` once.
- **Admin Package tab**: preselects what the tenant holds and partly uses
  (main) plus its requests, a trial only Omega Design plus its requests
  (this batch); card add-ons ending are listed and not preselected.
  `package-billing.reconcile` flags an add-on invoice paid after the
  workspace moved onto a package for a person to review.
- **Kept untouched from main**: the new-project panel and click sweep, the
  price book page, the signup shop ("Subscribe" is the SIGNUP's word, not
  a module surface's), the Stripe rail and its tests, the project-kind
  labels and the report chrome. `package.json` runs both sides' checks
  (`render-legacy-gates.js` and `render-editor-plan.js`; `teditorplan`,
  `tprojectkinds`, `tlegacygates`, `treportchrome`).

## New Project dialog — September 27, 2026

`editor.html`: the editor's own New Project dialog is no longer a BESS
dialog. Its title reads New Project (was New BESS Project), the name example
is neutral, a blank name saves as "New Project", and its `project.created`
event sends `vertical: null` until a type is chosen (as `omega-newproject.js`
and `omega-intake.js` do) instead of `'bess'`. Pinned in
`scripts/tests/tprojectkinds.js`.

## Projects list on a phone; first save's vertical — September 27, 2026

`editor.html`: the Projects window's search row (search, Sort, New Project)
now wraps (`flex-wrap`, the search box `flex:1 1 240px; min-width:0`): on a
390 px phone the search box keeps the first line and Sort + New Project sit
under it, where New Project used to end 150 px past the window's edge. On a
desktop it is one line as before. The editor's first save of a new project
(`saveProject`, no `_projectId` yet) now sends `project.created` with the
type it is saved with (`payload.type`, set only when one was chosen), else
`null`, instead of `'bess'`; no project.created in the editor says BESS by
default. Pinned in `scripts/tests/tprojectkinds.js`.

## Level 2 trenches both ways from the panel — September 28, 2026

"Did we figure out any way to trench two different directions without
overlapping?" (Menachem, 2026-09-28, for a Level 2 job). The guided build
already spurs: a charger clicked off the trench runs a straight spur from
the nearest point (2026-09-16). What it could not do was bend before the
first stall, and a panel snapped mid-run started the branch at the run's
far end.

- **Draw another trench (T)** in the charger step of the Level 2 and DCFC
  builds (`_dcfcDrawAnother` in `editor.html`): the first click lands on
  the trench already drawn (`_dcfcTapOn`, the panel or anywhere along it,
  a ring showing where), further clicks route it, Enter files it as a spur
  of the run it tapped (`spurOf`, `spurSeg`, `spurTapFt`), Esc or *Back to
  chargers* drops the draft with nothing written (`_dcfcDrawBack`). The
  chargers' run stays the root (`_dcfcFamily`), so a charger lands on
  whichever trench is nearest, its conduit walks that trench back to the
  panel, and `trenchTotals` digs each trench once, the parent as far as
  the tap. The surface toggle during that draft leaves the first trench's
  surface alone.
- The next run leaves the node just placed (`placeDcfcAt`, node step),
  not the far end of the run it was placed on.
- `scripts/tests/ttrenchkeep.js` holds both; `api/jarvis-help.js` tells
  Jarvis.
- The guide with screenshots is `guides/editor/Site-Map-Level-2-Two-Trenches.pdf`
  (moved from `docs/`, which Vercel does not serve, on 2026-09-29 so a field
  rep can be sent a link: `/guides/editor/` holds the editor's own guides,
  built by their own scripts; `guides/*.pdf` stays the Omega Logic set that
  `build.js` writes and `tguides.js` and the kit judge),
  made by `scripts/guides/site-map-level-2.js`: it runs the real Level 2
  build in Chromium on the offline harness (clicks and keys, the state
  asserted after each step) and prints the pages, so it can never show a
  screen the editor does not draw. Not in `build.js` (whose guides are the
  Omega Logic apps); rerun the script after a change to the build. The
  finish banner names the Level 2 unit now ("4 × Autel AC Pro (76.8 kW)",
  not "4 × DCFC (0 kW)"), and the ring marking where a second trench will
  start clears the panel icon.

## Service pedestal: a new utility service on the site map — September 28, 2026

"I'm doing a job where I'm putting 2 new pedestal services. Any way I can
show that in the site map?" (Menachem, 431-437 Sunderland St, Worcester,
2026-09-28). A pedestal service is a freestanding meter socket and main
breaker on its own base, fed by an underground lateral: a NEW utility
service out by the stalls. There was nothing to place for it, and the
counts the editor hands the EV Cost Workbook were every one zero.

- **Insert › Service Pedestal** (`rbInsert('svcped')`, `EQ`,
  `EQ_FOOTPRINT_FT` 3 × 2 ft, `ICONS.svcped`, the ribbon glyph in
  `omega-ribbon-icons.js`, an electrical note in `_deviceElecNote`). It is
  in the legend as Service Pedestal ×n.
- **Level 2 › Start from › New service pedestal** (`L2_SERVICE.pedestal`):
  the build places the service node as a flagged pedestal (`svcPedestal`)
  wearing the pedestal symbol, and the node's spec now follows the choice
  (it read "existing, verify available capacity" under every option). Two
  pedestal services are two builds.
- **The counts reach the workbook** (`_evCountsFromCanvas`): it read the
  element's `type` first, which is `eq` or `evgear` for everything ever
  placed, so no kind matched and bollards, pads, handholes, the meter,
  dual pedestals and future positions all went across as zero; it reads
  `eqId`, then `evKind`, now. New: `servicePedestal` (Insert or the
  build) and `newService`.
- **`ev-cost-workbook.html`**: `counts.servicePedestal` → `nServicePedestal`;
  a pedestal (or a service node the build named new) answers the service
  question as New service once an existing meter bank has had its say; a
  standard row on the metering line, priced per pedestal by its own rate
  (`STANDARD` fifth field → `case 'svcPedestal'`): the filed metering
  socket and labour, plus `STANDARD_ITEMS.l2.servicePedestal`, a pedestal
  hardware ALLOWANCE that the row's note says to confirm against the
  utility spec. Nothing appears without a pedestal on the drawing.
- `scripts/tests/tsvcped.js` holds all of it; `api/jarvis-help.js` tells
  Jarvis.

## The trench is the thing you drag — September 29, 2026

Two chargers clicked off the trench made a straight spur across the
building at 431 Sunderland Rd; dragging one charger's conduit moved that
one leg while the spur's band and the other leg stayed on the straight
line — "this weird ghost line ... it should only be one trench for the
right side" (Thomas, 2026-09-28).

- A click on any conduit the guided build laid in a drawn run opens the
  RUN's handles (`_trShow`, `#trench-verts`), not that one conduit's: a
  vertex drags, a faint midpoint becomes a bend, a double-click removes a
  point, Esc puts them away. A root run's first point is where it leaves
  the equipment and stays put; a spur's first point slides along its
  parent. Shift-click still selects the one conduit; Alt-click still adds
  a vertex to it alone.
- A trench taken apart by hand is put back together on opening. Site Map
  4 at the same address had every leg dragged off its trench one by one
  (all an earlier build let you do): twelve lines where there should be
  one — "a trench only happens once and then the run is on that"
  (Thomas, 2026-09-28). A fresh open of a trench (a click on a leg, not
  the redraw after a bend is born or a drag ends) re-lays every leg on
  it and, only when one actually moved (`_trSamePts`: as many points,
  none a pixel off; the build's tap on the run's own vertex sits a
  fraction of a pixel from the charger's whole-pixel centre and is not a
  change), writes ONE undo step and says so in the banner
  (`_trShow.relaid`). A trench whose legs already ride it writes nothing.
- `_dcfcRelayRun` re-lays every conduit laid in the run from its device,
  through the run as it is now, back to the run's start, then every spur
  off the run (whose tap slides to the nearest point on the new line) and
  their conduits; per frame during the drag, with anchors re-cut on
  release. `_trMoveVertex` / `_trInsertVertex` / `_trRemoveVertex` are the
  pure geometry; `scripts/tests/ttrenchedit.js` holds them.
- The drawn runs now travel with undo: both history cores (`pushHist` /
  `undoLast`, and the FIX 6 replacements that run at boot) snapshot and
  restore `S._trenches`, so an undo after a re-route or an extension puts
  the run and its legs back together instead of the legs on the old line
  under a run that kept the bend. `tundoleg.js` still passes.
- The Level 2 guide (`scripts/guides/site-map-level-2.js`) gains step 7,
  *Move a trench after it is drawn*, with two screenshots; Jarvis knows.

## Project capex is what Site Map's Run costed — September 29, 2026

The workspace home read "Pipeline capex —, 63 projects not priced yet"
over sixty-three sites whose cost sheets had priced every one (Tommy,
2026-09-28: "project capex should reflect the costs that are calculated
by the run function in the project site map editor"). The workspace
(`omega-workspace-today.js`), the dashboard rollup (`index.html`) and the
asset book (`omega-assets.js`) read `capex`, `incentive`, `annualRevenue`
and `bessKwh` straight off `projects/{id}`, and nothing the editor did
wrote them: `saveProject()`'s payload is an allowlist, and the only
writers of those fields were the demo seeds and NextNRG's backfill.

- `omegaRunRollup()` (beside `omegaRunDesign` in `editor.html`) captures
  the run's OWN totals once the engines have recomputed: Total install
  (`window._COST_TOTAL`, the contracted number when one is entered), the
  incentives netted (`_INC_TOTAL`), the net figure, year-one revenue
  (`_YR1_REV`) and the fleet `omegaBessFleet()` reads (placed, else the
  Config dialog's, as the cost sheet falls back). Kept on `S.costRollup`;
  a run that priced nothing (`_COST_TOTAL` 0: nothing placed, or out of
  scope) clears it and records nothing.
- `omegaRollupFields()` is what the record gets: `capex`, `incentive`,
  `capexAt`, `capexSource: 'site-map'`, plus `annualRevenue` only when the
  streams gave one and `bessKwh`/`bessKw` only when a battery is there.
  `saveProject()` names each field in its payload literal from that
  object, so undefined is stripped and an unpriced save never blanks a
  figure someone entered or backfilled. `_loadProject` resets the capture,
  as it does `vendorOverride`, so a figure never leaks between projects.
- `omegaRunSave()`: a priced run marks the record unsaved and saves at
  once (signed in, a project open, the load finished — the plot commit's
  condition), so the workspace shows it without waiting for the autosave;
  a read-only or unchecked plan (`OmegaCaps.packageAccess()`) waits, and
  the totals ride the next allowed save. `saveProject()` stays the one
  writer of the record.
- Not built: the Battery Sizer's `bessSizing` record still does not feed
  the flat fields, so a site sized there but never run in Site Map still
  reads "No battery size yet" on the home; a rail row naming the figure
  on the record.
- Tests: `scripts/tests/tcostrollup.js` (npm test) runs the three
  functions out of the editor against the sheet's totals, pins the payload
  literal and the load-side reset, and hands the fields to the real
  workspace rule: `$1.2M`, the site nobody ran the one "not priced yet".

## In flight reads the work done on the design — September 29, 2026

Eight Level 2 jobs on the Concord home each read "No battery size yet ·
0%" (Tommy: "these are all batteries these are l2's so the details that
show on the in flight tab should show the amount of work done on them, if
they have been designed and run then they are 100%"). The card's bar was
the pipeline stage (candidate = 0), and the Today rule asked every
candidate without a size for a battery, whatever kind of job it was.

- `omega-workspace-today.js` reads what KIND a job is through
  `omega-workspaces.js`, the ONE type table (the dialog's type and
  scopes, legacy names folded, the EV wizard's L2 / EVSE mark as the
  editor's Projects list reads it), never a second alias map;
  `workspace.html` now loads that library (its ribbon and rail hooks are
  no-ops without the editor's DOM). `wantsBattery` is true only for a
  kind whose focus carries storage (BESS, Solar + Storage, DCFC, a
  microgrid) or a record that declares no kind, so every legacy project
  reads as before.
- `progress(p)`: designed when equipment or conduit is on the site map,
  run when Site Map's Run costed it (`capexSource: 'site-map'` /
  `capexAt`, the mark the previous entry added), else priced when a
  figure is on the record; 50 and 100; a project past candidate reads the
  further of that and its stage, so a job in construction never reads 0.
  The card's bar is that percent, its meta line the kind of job
  (`kindLabels`) where there is no battery size, and its why the
  progress phrase — "Nothing on the site map yet", "Designed, not run
  yet" (a candidate that still needs something), "Designed and run ·
  Touched today". A battery candidate with no size still reads "No
  battery size yet" and opens the sizer.
- Today folds every non-battery job with nothing on the site map into
  ONE row (`design`, opening the oldest in Site Map), the twin of the
  size row; a Level 2 job is never asked for a battery size.
- Tests: `scripts/tests/tworkspacetoday.js` §10 (kinds off the one
  table, the percent, the phrases, the row, the card order);
  `tcostrollup.js` now hands the workspace a Level 2 site the run priced
  and reads "Designed and run" at 100%.

## Parcel lines — October 2, 2026

A customer asked for the map to "show the parcels so they know property
lines". Google's Maps JavaScript API has no parcel layer (the lines in the
consumer Maps app are not offered to developers), so View › Panels gains
**Parcel Lines** (`rb-parcels`, `pcToggle`, beside 3DEP Tiles), a view
setting like Solar Panels: remembered per browser (`omegaParcelLines`),
never saved with the drawing, never a shape on the plan. Designer mode, the
default ribbon on every legacy plan, keeps it (`/pcToggle/` in OmegaMode's
`KEEP`); it first landed in View › Canvas without that and was hidden on
legacy plans (Tommy, 2026-10-03: "it should show on the tools in the panels
in the editor under view").

- `omega-parcel-sources.js` (new, ES5, UMD) is the ONE list of public
  county and state parcel layers, each verified by hand on 2026-10-02 (the
  service answered and drew lines on an export tile): Cook, DuPage, Lake
  and Will counties (IL), North Carolina, New Jersey and Delaware
  statewide, and New York's participating counties. Each is drawn on the
  live Google map as an ImageMapType from the county's own `/export`, in
  one yellow line style with labels off where the service takes
  `dynamicLayers` (Lake's own cyan line layer where it does not). Free, no
  key; every service sends CORS headers, so the lines also land in map
  captures.
- `api/parcel.js` builds its county lookup table from the same list
  (`lookupLayers()`, byte for byte what it carried before), so a county
  that moves its layer is fixed once. The Cloudflare worker keeps its own
  attribute copy, as before.
- The parcel at the map centre is outlined from `/api/parcel` through
  `OmegaAutopilot.parcel` (Regrid where the plan carries it, the counties
  otherwise) and named by APN and acres; this is the line a site outside
  the public layers still gets. It is asked when the lines come on, then
  only where no public layer draws as the map settles somewhere new, never
  twice for a parcel found, and at most twelve times a page (Regrid is
  metered per lookup).
- The inline `OmegaParcels` block it replaces was console-only, and its
  South Carolina and Florida URLs answered "Invalid URL" (hosted
  FeatureServers, which have no `/export`); its Lake and North Carolina
  layer ids drew nothing. `OmegaParcels.status()` / `.sources()` remain.
- Tests: `scripts/tests/tparcellines.js` (the list, the tile maths, and the
  editor's block cut out of `editor.html` and run on a stand-in Google
  map); `scripts/tests/tparcel.js` (unchanged, now in `npm test`).

## 2026-10-03 — Site Discovery evidence handling

Site Discovery weighted ranking now runs in `/api/site-discovery`, guarded by the existing tenant/billing/member checks and the Omega Sites module. Missing or invalid active factors remain Verify with a weighted score range; zero is a real value, and all-zero weights are rejected. Grid proximity and load preference are explicitly not capacity approval or BESS sizing. CSV uses the shared quoted-field parser and safe export, imported names render as text, edits invalidate old results, and only returned tenant scope is saved. Removed seeded example candidates. Added 50-site/edge-case/access tests and a browser regression for quoted CSV, unknowns, stale results and mobile layout. No data migration.

## Parcel lines everywhere; a Finance tab; no label on its caption — October 3, 2026

Tommy, from the live editor at a customer's site in Peoria: "the whole point
is that we need the map to show the parcels like what the gis would show and
the property boundaries", then "build an api and get all the GIS data we can
get", "make sure text layers dont overlap", "put summary in estimate panel"
and "these should have their own tab in the panel finance".

- **Peoria County** joins `omega-parcel-sources.js` (DP/Cadastral layer 1,
  from z16), for drawing and for the server's point lookup (PIN,
  owner_name), and so do sixteen more Illinois counties found and verified
  the same day: Kane, Sangamon, McLean, St. Clair, Macon, Tazewell, Grundy,
  LaSalle, Madison, Logan, Adams, Coles, Knox, Lee, Boone and Winnebago
  (fifteen with a point lookup; Logan is a line layer). The ones not public
  or not reachable are named in the file. Every source carries a `test`
  point, and `scripts/check-parcel-sources.js` re-checks them all over the
  network (25 of 25 drew on 2026-10-03). Cook stays last in the lookup.
- **`api/parcel-tiles.js`** relays Regrid's nationwide parcel tiles. POST
  (a signed-in member of an active workspace) answers a ticket or why not
  (`not-configured`, `no-tile-access` after one remembered probe tile,
  `switched-off` by `toolOverrides.parcelTiles === false`); GET serves one
  PNG for a valid ticket, edge-cached for the month. The ticket is an HMAC
  of the month under a key derived from REGRID_TOKEN, the same for everyone
  so the edge cache is shared; last month's is honoured across the turn.
  Regrid's terms license the tiles for exactly this (a Tileserver
  subscription; regrid.com/terms/api). Their unkeyed endpoint answering is
  not a licence and is never used.
- The editor asks for a ticket when Parcel Lines comes on; where it gets
  one, a single Regrid layer replaces the county layers on that map, its
  dark-green lines repainted in the Parcel Lines yellow on a canvas (the
  tile is same-origin, so nothing is tainted). Without one, the county
  layers draw as before.
- **No label on its caption.** Two label lines, the icon and the button's
  padding came to ~57px where a 78px ribbon leaves ~50px, so every second
  line spilled onto the caption rule (onto the caption itself in macOS
  fonts). The ribbon's last style block now fixes the line heights in
  pixels and trims the button's padding: 50px over an 18px caption. The
  title bar gives way in order (key hints, then the search words, then the
  project name) instead of cutting "Pro" or wrapping "Ask Jarvis".
  `scripts/render-editor-plan.js` measures every label against its caption
  on every tab, packaged and legacy (Pro and Designer), and fails on the
  old CSS.
- **Finance tab** (`data-page="finance" data-module="finance"`): Push to
  Marketplace, Apply for Financing and Helios Intake move out of Output's
  Marketplace group with their caps unchanged; `finance.editorPage` is
  `finance`, so a package without Omega Capital sees the tab marked Opt in.
  Designer mode keeps it hidden, as those three were.
- **Summary** also sits in Estimate › Cost & ROI (`rb-est-summary`); the View
  copy stays, because Estimate is plan-gated and Summary is Omega Design's.
  The Estimate copy calls `openRpPanel('summary','estimate')`, which the
  catalog gives to Omega Estimate: an Omega Design command on a tab gated
  behind engineering made Omega Design itself read partly locked on lower
  legacy tiers (render-legacy-gates caught it).
- `render-admin-account.js`: the legacy fixture's dates follow the run (a
  fixed 2026-10-17 due date fell inside "due soon" on 2026-10-03).
- **Seventy-four public layers.** Twenty-two statewide services (WV, TX, AR,
  HI, VA, MA, MD, RI, VT, NH, ME, OH, WI, MN, NE, FL, CO, MT, WA, NV,
  Mississippi in two halves, Oregon's county taxlots) and twenty-six county
  and metro ones (California statewide; Los Angeles, San Diego, Orange,
  Riverside, Sacramento, Harris, Tarrant, Travis, Maricopa, Pima, Clark,
  Franklin OH, Oakland, Pennsylvania statewide, Allegheny, Hennepin, Jackson
  MO, St. Louis County, Marion IN, Davidson, Jefferson KY, Salt Lake,
  Multnomah, Hillsborough, Miami-Dade) join the list, each re-checked by a
  tile at its own `test` point (74 of 74 drew on 2026-10-03; Mississippi's
  server takes 15-30 s a tile, so the check now waits 45 s and prints the
  time). Twenty-three of them add a point lookup to `api/parcel.js`
  (43 in all); Pennsylvania's statewide lookup comes after every county
  inside it, Cook still last. Left out: Idaho's statewide layer (its
  licence keeps the data inside IDWR), and Dallas, Hamilton OH, King WA
  and Kankakee, which did not answer from here on the day; states that
  publish parcels only as a FeatureServer (no picture to draw) are not
  in it either. Regrid's relay is still what draws the rest.
- **One overlay, not seventy-four.** The editor draws every public layer
  through ONE custom map type: a tile holds an `<img>` for each layer whose
  box it touches (usually one), and a layer that refuses a tile hides its
  image. Seventy-four ImageMapTypes would have put a tile slot per layer
  per tile on the map. `OmegaParcels.opacity()` reaches the live tiles.



## 2026-10-05 — Connecticut parcel coverage

Added CT ECO's public municipal polygon service to the shared parcel source
registry. Its 169 municipal extents select only the town layers touching each
map tile; dynamic rendering keeps yellow outlines legible on satellite imagery
without sending all 169 layers in every URL. The existing editor overlay and
capture integration consume the same registry. UConn's municipal map vintages
vary; these are reference boundaries, not a survey or a claim of 2025 outlines.
The service does not advertise CORS on exported images, so captures may omit
these tiles under the existing capture policy.

Point lookup uses the CT GIS Office's separate 2025 FeatureServer collection,
through the existing authenticated, tenant/billing-checked /api/parcel chain.
Optional lookup.service allows display and record services to differ without
copying source URLs into the API or editor. No new pricing, scoring or eligibility
logic; existing server controls are unchanged. No collections or data migration.

Verified live yellow map tiles near Seaview Avenue in Bridgeport, Hartford and
New London, and a 2025 parcel record at 902 Seaview Avenue. The address in the
screenshot (925) was not asserted as an assessor-record address. Regression tests
cover municipal selection, bounded tile URLs, out-of-state exclusion, Connecticut
record mapping, existing county overlays and Regrid behavior.

---

## 2026-10-02 · Omega-Core: the skid, the R60, and its qualification in `/api/`

Omega-Core (Solela Edge Compute 75 kW + CleanCell R60 61.44 kWh / 60 kW on one
336 × 87 in skid, its own utility meter, a land lease to the charging-site
host, $450,000, 5-year minimum, removal or a fair-market-value buyout) went
into the editor as `DC_CATALOG.dc_omegacore` and Output › Omega-Core.

**Logic placed server-side before it was ever in a page** (CLAUDE.md, IP
protection): the three gates, the skid count the power carries, the lease
card, the host's payback arithmetic and the buyout band are
`api/_lib/omega-core.js` behind `api/omega-core.js`. The browser
(`omega-core-qualify.js`) collects the Run and the drawing, fans out through
`OmegaComputeLease.evidence` and renders. The price is not in `editor.html`.

**One rule each.** The fiber gate and the zoning classifier are
`api/compute-lease.js`'s `_model` (the first `_lib` to require an endpoint's
model — on purpose, rather than a second copy of the hard gate); the lateral
band and the escalated annuity are its too.

**The skid is not the host's.** A `derdc` shape was host load, host capex
(the $30k/kW pod benchmark and the DC electrical ROM) and a data-centre
classifier everywhere; `sh.omegaCore` is now skipped by each of those readers
(listed in `docs/OMEGA-CORE.md`) and counted as itself in the legend, the
Results rail, the BOM and the spec sheet.

**`applyBMCatalog` changed for every entry that carries an explicit `_inc*`
flag** (the R60 and every tenant product merged by `omega-bess-products.js`):
the catalog's own word on its PCS, transformer and disconnect now wins over
the >760 kW size rule. Entries without the flags behave as before.

**The skid's own economics (2026-10-05).** Tommy handed over the iQGen 75 kW
IT Load Cash Flow Model workbook ("this is how the Omega-Compute needs to be
modeled … white labeling it Omega Core Skid … customer facing version …
bankability"). `api/_lib/omega-compute-model.js` is that workbook as one pure
function — Chipset Library, CapEx Reference, Dynamic CapEx, Dynamic Cash Flow,
Scenario Comparison, Sensitivity — returned as `compute` on the Omega-Core
answer with the host's rent as a cost, bankability and a customer view; the
dialog takes the chipset, basis, utilisation, electricity, CAPEX basis, debt
and rent switch and prints a customer version or the full report. Pricing,
CAPEX and the cash flow stay in `/api/`; the browser carries no rate. Four
cells the sheet had pointing at the wrong row are corrected and named. The
default CAPEX basis is the recorded $450,000 skid price (Tommy, 2026-10-06:
"use the 450k skid price as the default"); the workbook's figures are pinned
on its own CMDC basis. Compute is priced at CoreWeave's public spot rate by
default (Tommy, 2026-10-06: "use spot as the default"; $2.46 per GPU-hour for
the H100, the cash-flow sheet's own basis), pinned with its fallback in
`tomegacore.js`; on-demand, inference and a typed rate stay choices.

**The rent (2026-10-03).** No Omega-Core rent is set, so the card
(`omega-core-lease-v2`) is a market reference read off cell-tower ground
leases and parking-stall rent, never an offer whatever the verdict, and the
dialog takes a rent (and escalator) typed per site, which the lease and the
host's figures follow. Still server-side: the browser sends the number, the
model prices it.

Open: compute revenue and ClearSky's return on the skid (belongs in
`api/_lib/compute-site.js` when Solela's figures arrive); ClearSky's own
standard rent; a signed comp set for the buyout band; the R60 in Clean Cell's
own tenant product list.


## 2026-10-06 — Value Stack: rates server-side, IRR, printable report

The editor's Analyze › Value Stack panel carried its own ZIP→state table,
regional rate typicals and aggregator revenue shares in editor.html — a rate
book shipped to every browser, already three PJM auctions stale against the
server's own dated figure. Moved per the IP rule ("where logic lives"):

- `POST /api/value-stack` (new) composes the pieces that already exist, one
  copy each: the dispatch-constrained annual stack is `api/_lib/vpp-sim.js`
  `simulate()` (the ONE hour-by-hour dispatch on the ONE tariff engine, with
  the grid programmes open at the ZIP and PJM capacity through
  value-stack.js); incentives are `value-stack.js incentives()` (ITC, and
  the ComEd rebate with its two conditions when the site is in ComEd); a
  missing project cost falls back to the ONE cost model at generic rates and
  the result says so. Gate mirrors `api/vpp-estimate.js` (verify-token, no
  service account), keyed on the editor tool; fails open on a missing
  omega_orgs record.
- `value-stack.js` gained `lifecycle()`: twenty years of the owner's share
  against the project's cost — degradation by what each stream is paid on,
  bill-side escalation, flat programme revenue, NREL-ATB-convention O&M, one
  augmentation back to nameplate — with IRR and payback from the finance
  engine's own `irr`/`payback` (proforma-engine.js), never a second root
  finder. Stated grade: unlevered, pre-tax, screening; the Pro Forma is the
  full treatment.
- `geocode.js` gained `reverse()` (Census geographies): the panel sends the
  map's own address and centre, the server resolves the ZIP and says which
  source answered. Never rejects; cached per rounded point.
- The panel (editor.html Patch 41) now auto-fills the site from the map,
  sends the drawn battery, the imported bill's demand charge and the run's
  own cost (`_COST_TOTAL`), renders the server's streams/IRR/payback, and
  prints a self-contained report (streams, monthly bill before/after,
  cumulative cash flow with the payback marked, incentives, every
  assumption with its source, the planning-grade disclaimer). The older
  sidebar Value Stack Estimator and `window._VS_ESTIMATE` are untouched.

Held by `scripts/tests/tvaluestack.js` (lifecycle honesty rules),
`tvalueapi.js` (the gate, the three site resolutions, the composition,
what leaves) and `tvaluepanel.js` (no rate table ships; the map fills the
address; the report carries charts and sources) — all three now in
`npm test` (tvaluestack.js had been orphaned).

Addendum (same day): **bankability**. The goal is bankable revenue, not
savings (Tommy, 2026-10-06), so each programme row in vpp-sim.js now
carries its counterparty facts (`bank`: who pays, the contract vehicle,
the tenor/reset — one copy, beside the ref), `value-stack.js bankability()`
arranges them into the investor's ladder (host savings become the project's
revenue only under an ESA; a planning rate is upside, never collateral),
and the endpoint runs a second lifecycle on computed + published rates
only. The panel shows the bankable case beside the all-in IRR; the report
gains "Revenue quality — what an investor can underwrite" (the ladder,
the four subtotals, the two-case comparison, the paperwork list: ESA,
aggregator/CSP agreement, assignable enrolments, §6418 ITC transfer).

Addendum 2 (2026-10-06): **the incentive book is utility- and market-
specific, and a daily scout keeps it true.** `value-stack.js` gained
`V.INCENTIVE_BOOK` + `rebatesFor(loc, segment, { itcClaimed })` — ComEd and
Ameren Illinois DG/storage rebates ($250/kWh large C&I, $300 residential,
each utility's own paper), California SGIP large-scale storage (Step 5;
the ITC-adjusted $180/kWh when the credit is claimed), NYSERDA's retail
blocks ($125 NYC/Westchester, $175 upstate, 20,000 kWh ceiling) and
Maryland's RCES grant (30% to $150k, planning-grade: first-come annual
budget). Every row carries tier, asOf, primary source and conditions; a
territory with no row gets the ITC alone and the response says so.
`incentives()` now takes a rebate LIST through the one arithmetic (the
legacy single-rebate fields stay for price-site.js). The ComEd conditions
were re-verified against the 2026 T&C, which RETIRED the Rate BESH supply
commitment in favour of SDVPP participation (Rider SDVPP, anticipated
2027-03-01) — the book and the tests now pin the 2026 terms.
`.claude/agents/incentive-scout.md` + a daily Routine (6:56am CT, fresh
session) re-verify every row against primary documents and open a draft PR
when something moved; data only, never the math, never a merge.

## 2026-10-12 — Editor IP audit: the notices are the LLC, the inventory is written

A customer's engineer proposed rebuilding Site Map. Audit in
`docs/EDITOR-IP-AUDIT-2026-10-12.md`. Fixed: every ownership notice in
`editor.html` named an individual and the console banner printed
`brandName()` — the tenant's white label — as the copyright holder; all are
`© 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.`
by literal now, with `<link rel="license">` to `/terms.html`. 64 shipped
files had no notice at all (root tool pages, `omega-sso.js`, `omega-tools.js`,
16 `api/` files, the consoles, the finance portal); all carry it.
`scripts/tests/tcopyright.js` holds it in `npm test`. CLAUDE.md no longer
claims a minifying build step (there is none). Still in the browser and
listed for the move, in order: the utility rate book, the pre-qual and
interconnect scorers, the cost engine, the viability thresholds, the
ground layout, catalog prices. `tsplash.js` now skips `.claude/` (a stale
worktree under it was failing the walk).

## 2026-10-12 — The utility rate book moved to the server (editor IP audit, item 1)

`api/_lib/utility-rates.js` (pure, ES5) now holds what `editor.html` carried
as three literals: the detailed IL/CT/MA/IN tables with their ZIP prefixes,
every state's primary utility and rates, the ZIP3→state ranges;
`GET /api/utility-rates?zip=|state=` answers ONE record to a workspace
sign-in or staff, never the table and never a utility's `zips`. The page
keeps `_FOM_UTIL_CACHE`, one record per ZIP prefix: `_fomGetUtility(zip)`
stays synchronous for its readers and returns the cached object (the bill
import's in-place edits persist as they did on the table entry) or a
pending one whose `_promise` resolves to the real record; the FOM demand
analysis, the Value Stack estimate, the interconnect score panel and the
report's Location tab re-run themselves when it lands; `_btmServiceAcceptance`
already guarded a null rate. `_fomStateForZip` (postal fact) stays.
`scripts/tests/tutilityrates.js` holds the library, the endpoint's gate, the
page (the book absent, the cache present, every reader pending-safe) and
runs the page's own cache block under a fake fetch. Editor render checks
(theme, plan chip, legacy gates) pass with it. Next on the list:
the cost engine (`docs/EDITOR-IP-AUDIT-2026-10-12.md`).

## 2026-10-13 — The cost engine moved to the server (editor IP audit, item 3)

`api/_lib/editor-cost.js` (pure, ES5) is Site Map's cost engine:
`rollup(q)` prices what `updateCostEst` priced in the page, with every
table the page carried — the benchmark book (PV by sector, the NREL
energy/power split, the pod band, the EIA generation classes), the $85/kWh
container rate and the 55% install share, the cost sheet's defaults, the
Eaton data-centre ROM with its N+1 rules, the EV price book (Autel dealer
cost beside list by tier, the other makes, the per-kW estimators) — and the
roll-up rules: scope gate, contingency, the range, the ITC basis, $/kW,
the contracted override. `POST /api/cost-rollup` (a workspace sign-in or
staff) answers it. The page's `updateCostEst()` is now a client:
`omegaCostQuantities()` gathers what is placed and what the sheet says
(the fleet by model, the configured list, counts, feet, the chargers as
quantities with the basis, generation shapes, the pods, the data-centre
facts, the solar kW, the building capex), one request per distinct
drawing coalesced over 120 ms with the latest winning, `_renderCostEst`
draws the lines and publishes every `window._COST_*` exactly as before,
and `omegaRunDesign` waits for the answer before it rolls up and saves.
`getBessCostAuto`, `omegaSolarCost`, `omegaBessBenchCost`,
`omegaGenBenchCost`, `omegaDataCenterROM`, `evChargerCosts`, `_evBook` and
`OmegaComputeCost.figures` read the last answer; `OMEGA_BENCH` and `DC_ROM`
keep only the citations and ratings the sheets print. A refused answer
reads "Not priced … Try again" and never wipes a priced figure. Held by
`scripts/tests/teditorcost.js` (the engine against the page's former
arithmetic, the gate, the page carrying no table, the collector cut from
the page and fed into the engine) and `scripts/render-editor-plan.js`,
which now answers `/api/cost-rollup` with the real engine in Chromium and
asserts the round trip (quantities out, no price in the request, the
server's total on the panel and in the Run). `tomegacore.js` reads the
skid's exclusion off the collector. Next: the pre-qual and interconnect
scorers (`docs/EDITOR-IP-AUDIT-2026-10-12.md`).

## 2026-10-13 — The two screening scorers moved to the server (editor IP audit, items 3–4)

`api/_lib/editor-score.js` (pure, ES5) behind `POST /api/editor-score
{action:'prequal'|'interconnect'}`: the pre-qualification tiers (benchmark
pair or the configured system's footprint tiers), the component scores,
the Priority Go / Conditional Go thresholds, the recommendation and the
capacity flag; the ISO map and friendliness scores, the headroom,
substation-distance and size curves, permitting, queue and parcel fit,
the factor weights and the evidence share. The server looks the utility
up itself from the rate book. The page sends facts (`_pqSystemFacts`, the
site's `_SITE_DATA`) through one cached `_scoreRequest`, and
`computeSitePreQual` / `computeInterconnectScore` stay synchronous for
their callers: a pending result carries `promise`, and `pqRecalc`, the
score panel and the report's Location tab re-run themselves. The answer
carries labels and ratings, never tiers or weights. `scripts/tests/
teditorscore.js` holds the engine, the gate, the page and the wrappers
cut from it; `render-editor-plan.js` answers the call with the real
library in Chromium and asserts both scores.

## 2026-10-13 — The Viability Workflow's judgment and the catalog's prices moved to the server (editor IP audit, items 5 and 7)

`api/_lib/editor-score.js` `viability` (action `viability` on
`POST /api/editor-score`): the Phase 1 site score — factor points for
space, demand, bill, clearance and site control (POI capacity and gen-tie
on an FTM project), the hard disqualifiers, the target-utility list, the
ordinance killers and blockers with their penalty, the Must-Have share and
the PASS / CONDITIONAL / FAIL thresholds; the Phase 2 BTM and FTM path
points; the Phase 6 revenue sum; the Phase 7 gate — capex build-up,
incentives, NPV, a bisected IRR (undefined when no root), payback and the
INVEST / HOLD / REDESIGN / REJECT thresholds; and the overall decision from
the gate statuses. The page's `calcP1`, `calcBTM`/`calcFTM`, `calcFin` and
`renderDecision` send the workflow's answers and gates through one cached
`_vwJudge()` and draw the answer; each says "Scoring…" while pending and
re-runs itself (`_vwPending`), Phase 2 re-draws when the path points land,
and `VW.fin` is still written for the scenario and the print. The thirteen
`eqcost` figures on `BESS_CATALOG` are `null` in the page and live in
`api/_lib/editor-cost.js` `CATALOG_PRICES`; the cost request carries the
catalog key per fleet model and configured unit, the engine prices it,
and the config dialog says a blank cost is priced from ClearSky's book.
Held by `teditorscore.js` and `teditorcost.js`.

Not moved, on purpose: the ground-layout walk (`computeGroundLayout`) is
called synchronously by fourteen drawing and sizing flows, one in a GCR
search loop; a round trip there would make auto-layout unusable, and its
assumptions (GCR, W/sqft, table sizes, DC:AC) are published convention.
The guided-build step tables are UI sequences bound to page functions by
name; they encode electrical convention, not a method. Both are recorded
in `docs/EDITOR-IP-AUDIT-2026-10-12.md` as left in the page and why.

## 2026-10-13 — The EV Cost Workbook's price books moved to the server

`api/_lib/ev-pricebook.js` (pure, ES5) behind `POST /api/ev-price
{action:'rates'|'baseline'|'ng'|'dcfc'}`: the Eversource rate card
calibrated on five filed submissions, the Level 2 baseline from four closed
jobs, the standard items, the National Grid price book (the confirmed
$2,000 / $3,050 a plug, the per-plug band, the panel packages), the DCFC
baseline and its labour curves, `designRate`, `scopeNote` and the whole
`standardRate` switch (`standardRateIn`, over a context the page sends).
The page's `standardRate`, `applyBaselineFromSite` and `ngPriceBook` are
cached clients: a pending rate is `undefined` and `syncCivil`,
`syncDesign`, `priceCivilFromDrawing` and `addStandardRows` leave the line
as it is and come back when the answer lands (one re-render per batch);
the baseline lands on the sheet when its answer does; the National Grid
check reads the version, band and panel figure off the answer (`NG_LAST`).
Rate settings keep a rep's overrides as the record and ride them on every
request; the defaults the panel shows are the answer's card. Permitting
stays a 3% rule on the page (it is printed in the note). Goldens captured
from the page before the move (`scripts/tests/fixtures/
ev-pricebook-goldens.json`, two reference jobs, every bucket × row) hold
the library in `scripts/tests/tevpricebook.js`; `tngpricebook.js`,
`tesma.js` and `tsvcped.js` now price with the library and read the
sheet with the page.

## 2026-10-13 — Custom Shape canopy and Custom Area trace a new outline every press

Tommy: "when i do the custom solar canopy and i go to do it again it keeps
generating on what we have and doesnt let me do another solar spot." Both
Solar → Canopy (Custom Shape) and Solar → Custom Area built at once when
any closed shape was already on the canvas, on the LARGEST one — a traced
building, the parcel, a compound fence — so once anything was drawn the
second press rebuilt over the building instead of letting a second spot be
traced. Each press now arms the polyline and builds on the outline THAT
press produced, told apart by id (never by count or by size); ESC ends the
watch. `openAutoLayout(boundaryPts)` takes the outline it is handed, else
guesses as before; `omegaCanopyFromShape()` with no shape falls back to the
largest PLAIN outline (no `omegaRole`, `_visArch`, `omegaBuilding`,
`omegaFence`, `omegaCampus`, `omegaCompute`, `isSiteBoundary`, `locked`).
`scripts/tests/tcanopytrace.js` cuts both blocks out of the page and holds
it (it fails on the editor before the change).

## 2026-10-13 — Solar priced per kW-DC by mount, on its own; a selected array frames itself

Tommy: "make sure the solar is priced correctly per kw and that is
generated independant on what the compute skid is." The cost engine priced
every array at the sector band by size, so a traced canopy cost the same
$/W as a ground array. `api/_lib/editor-cost.js` now prices solar per
mount — ground and rooftop at the sector band of the whole programme,
a canopy at `BENCH.pvCanopy` ($2.75/Wdc, an industry range, named in
`sources.pvCanopy`) — the sheet's Solar PV ($/Wdc) winning for every
mount, one row per mount on `lines.solar.rows` (kW the page could not
place by mount, a previewed layout, is plain PV at the band), and nothing
else on the drawing moves it: the Omega-Core skid is never a pod there
and the line is the same with or without it. The page sends
`q.solar.byMount` (`omegaSolarByMount()`: `canopy` / `mount:'adjacent'`
→ canopy, `roof` → rooftop, else ground), the cost breakdown shows each
mount at its rate, and the Results rail adds *Solar $/W*, the solar's own
rate beside the project's blended $/W. `_shapeBBox` gives a one-point
array (`dersolar` with `wPx`/`hPx`) and a compute unit (`derdc`, lf × wf
about its point) their real box, so a selected canopy is framed with its
handles and delete X on its corner instead of a 1×1 box. **The field lock
no longer makes a canopy unclickable** (Tommy: "i need to be able to click
on this and the x comes up and i click it x and delete it"): the lock's
capture-phase guard swallowed every press on an auto-layout array, so a
traced canopy could be neither selected nor deleted; it now SELECTS the
shape in Select mode (frame, handles, delete X; once per press) and only
refuses the drag, so the lock still stops a pan from nudging the field.
Custom Shape and Custom Area both land their array selected in Select
mode. Held by `scripts/tests/teditorcost.js` (solar by mount, the page
collector with and without the skid) and `tcanopytrace.js` §6–8.

## 2026-10-13 — Laying out a solar array never runs the fence-and-tie pass

Tommy: "when i hit generate its doing a compute system it should only be
doing solar if im doing a custom solar system"; "because i have placed a
bess its putting a whole thing." The pass that fences every compound,
places a master controller, trenches a duct bank from each back to it and
draws the access road and bollards (editor patch 83, `OmegaFenceTie`)
followed `applyGroundLayout`, and its solar-only guard holds only while
solar is ALL there is: with a battery or the Omega-Core skid on the
drawing, Auto Layout's Generate (Custom Area, Custom Shape) placed the
panels and then the whole balance of plant. The hook on the layout
applier is gone; the pass still follows a guided site build
(`OmegaSiteBuild.build`) and runs when asked for (Design Site,
`from:'campus'`; the Fence & Tie button, `bop:true`). Held by
`scripts/tests/tfencepass.js` (fails on the editor before).

## 2026-10-09 — Mission tasks, email context and sales ownership

- Task priority scoring moves from mission.html to omega-twin functions/lib/task-priority.js. The same server score protects NOW tasks from automatic archiving, alongside explicit now/today/high priorities.
- The twin archives proposed tasks after 14 days without task/email activity, retains every document, and supports restore. Meeting replay preserves existing tasks and drafts. Deploy the companion twinChat, runIngest and runAnalyze changes before this UI.
- Outbox rows show Gmail thread context from the ingest loop, with sent/incoming dates and changed-since-draft warnings. Matching requires exact normalized subject and recipient; ambiguous matches remain unlinked. It does not infer that a sent message completed a task or send mail.
- Sales uses existing sales_prospects and sales_activity: human/AI owner, referral attribution, USD value, stage and next action/date. Staff writes are transactional; agents cannot overwrite ownership or deal values. Existing contacts and history remain. No collections or rule changes.
- Validated sales unit/API checks, lifecycle pagination and Gmail-context tests, and desktop/phone browser checks.
## 2026-10-09 — Office agent workspace (local, pending release)

Mission Office gains readable cards, editable Sales/Marketing profiles,
account import and multi-account activities. Profiles/tasks use the existing
server-only sales_config collection; prospects and audit events stay in the
existing CRM collections. Claim/state validation, assignment authorization,
and optional AgentMail provisioning/drafting are in api/_lib/office-roster.js
and api/_lib/office-mail.js, never browser logic. No pricing/financial logic
was added or moved. No rules, tenant data, or provider-switch settings changed.
Calling and new-identity sends remain unavailable; the interface reports that
explicitly. The optional email service needs its server credential and a real
account before inboxes can be created. Jarvis runner integration is paired
with the CLI changes; see jarvis/docs/OFFICE-RUNNER.md for release ordering.


The same release adds default Reading Comfort across Mission: larger system
text, opaque slate panels, no scanline/dimming overlays or text glow, clearer
controls, and a persisted Comfort/Cinematic toggle plus larger-text setting.
Character selection stays independent. Browser checks cover both viewport
sizes and reading preference persistence. The existing provider settings UI
from origin/main is preserved; its Office scope text now reflects runner state.

## 2026-10-09 — Chief of Staff, Legal, and provider visibility

Ada retains the ADMIN machine ID with a Chief of Staff label, a compact view of existing private twin tasks/calendar and office decisions, and owner-only capture through the existing authenticated twin `/task`. Household balances/payment automation are unconnected; no financial data is written to the sales book. The Legal AI desk supports human General Counsel Scott Henry, keeps confidential material out of shared intake, and uses Scott’s address verified in existing sent correspondence (scott@clearsky-usa.com); no automatic legal sends. Existing mailbox connection verifies the inbox with AgentMail before storing its identity.

Reviewed and integrated the Grok UI from PR #270 without changing partner access controls. System separates Grok text responses from the Muse/Grok Bot companion apps and shows missing bridges honestly. Office execution stays on tool-capable Claude/ChatGPT. No proprietary calculations added to browser code; no new Firestore collections or rules.

Validation: sales/roster/mail suites; desktop and 390px Office/private-capture tests; provider settings on an isolated HTTP fixture (18795, never live 8795); inline JS parse and diff checks.


### Brain inventory — 2026-10-09 (local, not released)
Owner-only `/api/brain-inventory` counts all root collections and 27 known nested collection groups, subtracting root overlaps. Counts and illustrative time-value scenarios run server-side in `api/_lib/brain-inventory.js`; no raw records or credentials leave that endpoint. `mission.html` adds an independent mobile-first summary, coverage gaps, honest error states and graph work only while the Brain view is visible. Existing unrelated Office edits remain in the working tree; release only the Brain patch. Checks: `scripts/test-brain-inventory.js`, `scripts/render-brain-inventory.js`, inline-script parse check. No data migration or production write.


### Brain evidence consumption — 2026-10-09 (local, not released)
Expanded the inventory into a read-only evidence feed: ten canonical sources, exact deal/project/financing and meeting/source links, coverage and date metadata, primary/exhausted analysis classification, source-referenced findings and an explicit unassessed bankability checklist. One `brain-evidence` module serves the private owner API and read-only CLI; no raw messages, financial amounts, or customer names in the packet. Department bot preflight lives in Jarvis `jarvis_knowledge.py` / `jarvis_office.py`, adds a receipt and validates model-declared finding IDs. Local reader copies installed in the primary core checkout for the existing scheduler; they must match this release. The cloud dashboard is still pending release. No retry flags, customer records, schedules, permissions or finance settings changed. Tests: evidence module/API, existing inventory, Office scheduling (15), knowledge handoff (3), phone/desktop rendering and inline scripts. A real Codex read-only consumption run returned the live packet ID and correct source-linked counts; this was not an operational bot run or proof of a financial benefit.

Customer coverage correction: Brain separates tenant/user records from sales and displays registered tenants with owned/shared project references, direct workspace membership counts, team records and partner-user records. No unique-user or paying-customer claim. Bounded projected reads explicitly label unavailable/partial sources. The bot evidence reader now checks team and partner-user tenant links. Preview screenshots carry a TEST PREVIEW banner. Verified live 2026-10-10T00:22Z: 26 active-status tenant records, 288 projects (269 linked, 17 missing org, 2 unresolved), 37 workspace memberships, 60 team records (5 unresolved), 7 partner-user records. No production data changed.
### Outbox correspondence — 2026-10-09
Draft subjects generated from meeting actions often differ from actual Gmail subjects. The ingest worker now supplies recent recipient correspondence (90 days, five threads), separately labelled from exact matches. Outbox exposes the real subjects, sent/received dates and Gmail links. Recipient-only correspondence never completes a draft or reopens a task. Missing recipients are explicit. Matching and Gmail access remain server-side in omega-twin.


## 2026-10-10 - CleanCell references in BOTH battery pickers

The sizing catalog and the BESS Pad placement menu now consume the same
revisioned CleanCell reference records. Both feature the three Rev H products
first, retain other manufacturers and keep selection by SKU rather than array
position. Late tenant-catalog loading cannot displace the featured group.

The placement menu previously read only GOTION_CATALOG_DIMS, so adding a record
to BESS_CATALOG could never expose it there. The adapter does not invent entries
in that dimensions table: CC290 uses its cabinet reference; the two 1 MW
products require an entered footprint and retain an unverified geometry basis.
Model identity, AC kW, DC kWh and geometry provenance survive plain, assembly,
cluster and quick placement. Catalog package-arrangement flags override the
legacy size heuristic only on explicitly marked reference records. No pricing,
scoring, dispatch or approval engine changed; no database mutation or migration.

Regression: scripts/render-cleancell-pickers.js runs the actual editor
functions and actual pad modal at 1280px and 390px, with map rendering, auth and
network stubbed. It tests both orders, late tenant load, manual dimensions,
identity/ratings, native placement, integrated PCS, custom entry and reopen.

## 2026-10-11 — Portfolio & Assets on the workspace shell; the register acts on a selection

`portfolio.html` and `site-crm.html` wear `omega-workspace-shell.js` (the
rail with Portfolio on it, the switcher topbar, the side panel, the phone tab
bar) instead of their own EnergyOS topbar; `OmegaWorkspaceShell.currentKey()`
marks both pages Portfolio. The register had been stuck on "Loading…": the page
started Firebase a second time after `omega-tenant.js` had, and the throw
killed its boot before sign-in was read. Both pages now boot the way the
marketplace does (the sign-in, then `OmegaTenant.onEntitlements`, with the
address as the fallback workspace).

The register reads each site's stored pro forma (`latestProforma`, which
`proforma-run` now carries with capital, NPV, payback, pods and kW) and shows
investor IRR, capital and payback per row; a row opens the side panel with the
figures and the hand-offs. The checkboxes make a selection (shift-click for a
range) and the action bar asks the endpoint per site: `send-to-editor` (ONE
`projects/{id}` per site, in `omega-newproject.js`'s shape, `siteId` on the
project and `projectId` on the site, idempotent), `send-to-finance` (ONE
`fin_projects/{id}` per site in the financing portal's own shape: `open` with
the investor capital as the ask when a scenario is on file, else a `draft`),
`proforma-bulk`, `site-set-status`, `site-tag`, `site-archive` /
`site-restore` (`?archived=1` lists them), `site-delete` (admin). Export IRR is
a CSV of the selection; Export term sheets is one PDF per site from
`GET /api/site-crm?agreement=1`: `api/_lib/site-agreement.js` composes the Site
SPV term sheet from the record and the latest scenario (read, never invented;
a blank is "Not provided"; an unsized site names no capital or return; the
site's flags print as conditions) and renders it with the self-hosted pdf-lib
(`vercel.json` bundles it for the function). Every page of it says DRAFT.

Tests: `scripts/test-site-crm.js` (30, now on `npm test`); the workspace
render check (`npm run check:workspace`, flow) boots the register and the site
record on the Firebase double, answers `/api/site-crm` in the endpoint's
shape, and asserts the shell, the stored IRR per row, the side panel, the
action bar, a posted bulk action and the phone layout.

**The compute IRR, the deck and the capital request (same day).** `site-model`
(`api/_lib/site-model.js`: the ONE mapping from a site record to the Compute
Site Pro Forma's input; what is missing is named, nothing defaulted) runs
`compute-site.js` on the one finance engine behind the compute pro forma's own
gate, stores the answer whole under `sites/{id}/models/{id}` and its figures
as `latestModel`; `site-model-bulk` runs ten at a time. The site record's
*Investor deck & capital* tab shows the IRR tool's headline tiles, the three
structures and the SAME investor deck (`proforma-logic.js`, print to PDF);
the register's IRR and Project cost columns read the model once it has run,
and a `Capital` column reads the deal LIVE (`capitalJoin`): Not sent, Draft,
Open · n offers, Funded (awarded). `send-to-finance` asks for the total
project cost (`askOf`, `capitalRequest{}` on the deal). Grid Atlas takes
`?q=<address>` and opens there. Tests: `scripts/test-site-crm.js` (34) and
the render check's portfolio and site-record flows, which run the real model
on the fixture site.

**The asset-manager draft folded in (PR #286, same day).** One collection set,
one door, one page: `api/_lib/portfolio/register.js` + `register-ext.js` (the
draft's gateway, renamed onto `sites` and `site_*`, our `omega_audit`, our
file records; `site-bridge.js` keeps the register's facts and the CRM's flat
fields on one record) are mounted on `/api/site-crm` by `REG.owns(req)`.
Folded: the previewed import with diff, conflicts and undo (EVCS intake by
signature, the EVCS model package, the generic list; the `x:`-prefixed XLSX
reader fix and the macro / external-link refusal), facts with provenance and
review, saved views, portfolios, CSV export, power evidence and shared
envelopes, interval coverage, bills and the review queue, versioned results
with stale propagation, XIRR with no-root / multi-root disclosure,
`legacyPod` on `proforma.js` (parity pinned offline; T26 on the private
file), IQGEN as a separate set, finance packages with server-side gates and
one private submission, the CRM pipeline (its follow-ups on the site CRM's
own Today index), durable jobs, the workspace widget beside Pulse and the
feed. Dropped: `asset_*`, `api/portfolio-assets.js`, `portfolio-assets.html`,
the hub flag, the draft's page UI test, and our `scripts/import-evcs-sites.js`
(the register's profile and `scripts/seed-evcs-portfolio.js` are the one
importer). The site record gains *Power & bills* and the package + Terra
cards on the capital tab; the register page sends a workbook through the
previewed import and ranks positive IRRs first. `send-to-partner` mails a
site to Terra Energy (the solar partner) with the address from the
environment or the deal room's settings, never a constant. Tests:
`npm run test:portfolio` (the draft's T01–T35 re-homed on the register
module; the real-workbook suites skip without the private files).
Before go-live: deploy `firestore.rules` by hand before or with the API; the
EVCS seed refuses unless `omega_orgs/evcs.com` exists; close PR #286.

## 2026-10-13 — Custom Shape canopy and Custom Area trace a new outline every press

Tommy: "when i do the custom solar canopy and i go to do it again it keeps
generating on what we have and doesnt let me do another solar spot." Both
Solar → Canopy (Custom Shape) and Solar → Custom Area built at once when
any closed shape was already on the canvas, on the LARGEST one — a traced
building, the parcel, a compound fence — so once anything was drawn the
second press rebuilt over the building instead of letting a second spot be
traced. Each press now arms the polyline and builds on the outline THAT
press produced, told apart by id (never by count or by size); ESC ends the
watch. `openAutoLayout(boundaryPts)` takes the outline it is handed, else
guesses as before; `omegaCanopyFromShape()` with no shape falls back to the
largest PLAIN outline (no `omegaRole`, `_visArch`, `omegaBuilding`,
`omegaFence`, `omegaCampus`, `omegaCompute`, `isSiteBoundary`, `locked`).
`scripts/tests/tcanopytrace.js` cuts both blocks out of the page and holds
it (it fails on the editor before the change).

## 2026-10-13 — A selected array frames itself; Custom Area lands its array selected

`_shapeBBox` gives a one-point array (`dersolar` with `wPx`/`hPx`) and a
compute unit (`derdc`, lf × wf about its point) their real box, so a
selected canopy is framed with its handles and delete X on its corners
instead of a 1×1 box at the top-left corner (Tommy, 2026-10-13: "the x
should come up"). Auto Layout's Generate (Custom Area) lands its array
selected in Select mode, as Custom Shape does (#295). The field lock
itself is #295's: it covers only what the pack placed. Held by
`scripts/tests/tcanopytrace.js` §6–7.

## 2026-10-13 — Laying out a solar array never runs the fence-and-tie pass

Tommy: "when i hit generate its doing a compute system it should only be
doing solar if im doing a custom solar system"; "because i have placed a
bess its putting a whole thing." The pass that fences every compound,
places a master controller, trenches a duct bank from each back to it and
draws the access road and bollards (editor patch 83, `OmegaFenceTie`)
followed `applyGroundLayout`, and its solar-only guard holds only while
solar is ALL there is: with a battery or the Omega-Core skid on the
drawing, Auto Layout's Generate (Custom Area, Custom Shape) placed the
panels and then the whole balance of plant. The hook on the layout
applier is gone; the pass still follows a guided site build
(`OmegaSiteBuild.build`) and runs when asked for (Design Site,
`from:'campus'`; the Fence & Tie button, `bop:true`). Held by
`scripts/tests/tfencepass.js` (fails on the editor before).

## 2026-10-12 — Editor IP audit: the notices are the LLC, the inventory is written

A customer's engineer proposed rebuilding Site Map. Audit in
`docs/EDITOR-IP-AUDIT-2026-10-12.md`. Fixed: every ownership notice in
`editor.html` named an individual and the console banner printed
`brandName()` — the tenant's white label — as the copyright holder; all are
`© 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.`
by literal now, with `<link rel="license">` to `/terms.html`. 64 shipped
files had no notice at all (root tool pages, `omega-sso.js`, `omega-tools.js`,
16 `api/` files, the consoles, the finance portal); all carry it.
`scripts/tests/tcopyright.js` holds it in `npm test`. CLAUDE.md no longer
claims a minifying build step (there is none). Still in the browser and
listed for the move, in order: the utility rate book, the pre-qual and
interconnect scorers, the cost engine, the viability thresholds, the
ground layout, catalog prices. `tsplash.js` now skips `.claude/` (a stale
worktree under it was failing the walk).

## 2026-10-12 — The utility rate book moved to the server (editor IP audit, item 1)

`api/_lib/utility-rates.js` (pure, ES5) now holds what `editor.html` carried
as three literals: the detailed IL/CT/MA/IN tables with their ZIP prefixes,
every state's primary utility and rates, the ZIP3→state ranges;
`GET /api/utility-rates?zip=|state=` answers ONE record to a workspace
sign-in or staff, never the table and never a utility's `zips`. The page
keeps `_FOM_UTIL_CACHE`, one record per ZIP prefix: `_fomGetUtility(zip)`
stays synchronous for its readers and returns the cached object (the bill
import's in-place edits persist as they did on the table entry) or a
pending one whose `_promise` resolves to the real record; the FOM demand
analysis, the Value Stack estimate, the interconnect score panel and the
report's Location tab re-run themselves when it lands; `_btmServiceAcceptance`
already guarded a null rate. `_fomStateForZip` (postal fact) stays.
`scripts/tests/tutilityrates.js` holds the library, the endpoint's gate, the
page (the book absent, the cache present, every reader pending-safe) and
runs the page's own cache block under a fake fetch. Editor render checks
(theme, plan chip, legacy gates) pass with it. Next on the list:
the cost engine (`docs/EDITOR-IP-AUDIT-2026-10-12.md`).

## 2026-10-13 — The cost engine moved to the server (editor IP audit, item 3)

`api/_lib/editor-cost.js` (pure, ES5) is Site Map's cost engine:
`rollup(q)` prices what `updateCostEst` priced in the page, with every
table the page carried — the benchmark book (PV by sector, the NREL
energy/power split, the pod band, the EIA generation classes), the $85/kWh
container rate and the 55% install share, the cost sheet's defaults, the
Eaton data-centre ROM with its N+1 rules, the EV price book (Autel dealer
cost beside list by tier, the other makes, the per-kW estimators) — and the
roll-up rules: scope gate, contingency, the range, the ITC basis, $/kW,
the contracted override. `POST /api/cost-rollup` (a workspace sign-in or
staff) answers it. The page's `updateCostEst()` is now a client:
`omegaCostQuantities()` gathers what is placed and what the sheet says
(the fleet by model, the configured list, counts, feet, the chargers as
quantities with the basis, generation shapes, the pods, the data-centre
facts, the solar kW, the building capex), one request per distinct
drawing coalesced over 120 ms with the latest winning, `_renderCostEst`
draws the lines and publishes every `window._COST_*` exactly as before,
and `omegaRunDesign` waits for the answer before it rolls up and saves.
`getBessCostAuto`, `omegaSolarCost`, `omegaBessBenchCost`,
`omegaGenBenchCost`, `omegaDataCenterROM`, `evChargerCosts`, `_evBook` and
`OmegaComputeCost.figures` read the last answer; `OMEGA_BENCH` and `DC_ROM`
keep only the citations and ratings the sheets print. A refused answer
reads "Not priced … Try again" and never wipes a priced figure. Held by
`scripts/tests/teditorcost.js` (the engine against the page's former
arithmetic, the gate, the page carrying no table, the collector cut from
the page and fed into the engine) and `scripts/render-editor-plan.js`,
which now answers `/api/cost-rollup` with the real engine in Chromium and
asserts the round trip (quantities out, no price in the request, the
server's total on the panel and in the Run). `tomegacore.js` reads the
skid's exclusion off the collector. Next: the pre-qual and interconnect
scorers (`docs/EDITOR-IP-AUDIT-2026-10-12.md`).

## 2026-10-13 — The two screening scorers moved to the server (editor IP audit, items 3–4)

`api/_lib/editor-score.js` (pure, ES5) behind `POST /api/editor-score
{action:'prequal'|'interconnect'}`: the pre-qualification tiers (benchmark
pair or the configured system's footprint tiers), the component scores,
the Priority Go / Conditional Go thresholds, the recommendation and the
capacity flag; the ISO map and friendliness scores, the headroom,
substation-distance and size curves, permitting, queue and parcel fit,
the factor weights and the evidence share. The server looks the utility
up itself from the rate book. The page sends facts (`_pqSystemFacts`, the
site's `_SITE_DATA`) through one cached `_scoreRequest`, and
`computeSitePreQual` / `computeInterconnectScore` stay synchronous for
their callers: a pending result carries `promise`, and `pqRecalc`, the
score panel and the report's Location tab re-run themselves. The answer
carries labels and ratings, never tiers or weights. `scripts/tests/
teditorscore.js` holds the engine, the gate, the page and the wrappers
cut from it; `render-editor-plan.js` answers the call with the real
library in Chromium and asserts both scores.

## 2026-10-13 — The Viability Workflow's judgment and the catalog's prices moved to the server (editor IP audit, items 5 and 7)

`api/_lib/editor-score.js` `viability` (action `viability` on
`POST /api/editor-score`): the Phase 1 site score — factor points for
space, demand, bill, clearance and site control (POI capacity and gen-tie
on an FTM project), the hard disqualifiers, the target-utility list, the
ordinance killers and blockers with their penalty, the Must-Have share and
the PASS / CONDITIONAL / FAIL thresholds; the Phase 2 BTM and FTM path
points; the Phase 6 revenue sum; the Phase 7 gate — capex build-up,
incentives, NPV, a bisected IRR (undefined when no root), payback and the
INVEST / HOLD / REDESIGN / REJECT thresholds; and the overall decision from
the gate statuses. The page's `calcP1`, `calcBTM`/`calcFTM`, `calcFin` and
`renderDecision` send the workflow's answers and gates through one cached
`_vwJudge()` and draw the answer; each says "Scoring…" while pending and
re-runs itself (`_vwPending`), Phase 2 re-draws when the path points land,
and `VW.fin` is still written for the scenario and the print. The thirteen
`eqcost` figures on `BESS_CATALOG` are `null` in the page and live in
`api/_lib/editor-cost.js` `CATALOG_PRICES`; the cost request carries the
catalog key per fleet model and configured unit, the engine prices it,
and the config dialog says a blank cost is priced from ClearSky's book.
Held by `teditorscore.js` and `teditorcost.js`.

Not moved, on purpose: the ground-layout walk (`computeGroundLayout`) is
called synchronously by fourteen drawing and sizing flows, one in a GCR
search loop; a round trip there would make auto-layout unusable, and its
assumptions (GCR, W/sqft, table sizes, DC:AC) are published convention.
The guided-build step tables are UI sequences bound to page functions by
name; they encode electrical convention, not a method. Both are recorded
in `docs/EDITOR-IP-AUDIT-2026-10-12.md` as left in the page and why.

## 2026-10-13 — The EV Cost Workbook's price books moved to the server

`api/_lib/ev-pricebook.js` (pure, ES5) behind `POST /api/ev-price
{action:'rates'|'baseline'|'ng'|'dcfc'}`: the Eversource rate card
calibrated on five filed submissions, the Level 2 baseline from four closed
jobs, the standard items, the National Grid price book (the confirmed
$2,000 / $3,050 a plug, the per-plug band, the panel packages), the DCFC
baseline and its labour curves, `designRate`, `scopeNote` and the whole
`standardRate` switch (`standardRateIn`, over a context the page sends).
The page's `standardRate`, `applyBaselineFromSite` and `ngPriceBook` are
cached clients: a pending rate is `undefined` and `syncCivil`,
`syncDesign`, `priceCivilFromDrawing` and `addStandardRows` leave the line
as it is and come back when the answer lands (one re-render per batch);
the baseline lands on the sheet when its answer does; the National Grid
check reads the version, band and panel figure off the answer (`NG_LAST`).
Rate settings keep a rep's overrides as the record and ride them on every
request; the defaults the panel shows are the answer's card. Permitting
stays a 3% rule on the page (it is printed in the note). Goldens captured
from the page before the move (`scripts/tests/fixtures/
ev-pricebook-goldens.json`, two reference jobs, every bucket × row) hold
the library in `scripts/tests/tevpricebook.js`; `tngpricebook.js`,
`tesma.js` and `tsvcped.js` now price with the library and read the
sheet with the page.

## 2026-10-13 — Solar priced per kW-DC by mount, on its own line

Tommy: "make sure the solar is priced correctly per kw and that is
generated independant on what the compute skid is." The cost engine priced
every array at the sector band by size, so a traced canopy cost the same
$/W as a ground array. `api/_lib/editor-cost.js` now prices solar per
mount — ground and rooftop at the sector band of the whole programme,
a canopy at `BENCH.pvCanopy` ($2.75/Wdc, an industry range, named in
`sources.pvCanopy`) — the sheet's Solar PV ($/Wdc) winning for every
mount, one row per mount on `lines.solar.rows` (kW the page could not
place by mount, a previewed layout, is plain PV at the band), and nothing
else on the drawing moves it: the Omega-Core skid is never a pod there
and the line is the same with or without it. The page sends
`q.solar.byMount` (`omegaSolarByMount()`: `canopy` / `mount:'adjacent'`
→ canopy, `roof` → rooftop, else ground), the cost breakdown shows each
mount at its rate, and the Results rail adds *Solar $/W*, the solar's own
rate beside the project's blended $/W. Held by
`scripts/tests/teditorcost.js` (solar by mount; the page collector with
and without the skid).

## 2026-10-17 — CAD and 3D Site Plan integration preview

`codex/editor-v2-integration` combines the current #339 CAD branch with
#351's 3D view and main. The CAD branch's newer Firebase sign-in and guided
build handling are retained. The original Site Map remains separate.
3D component pricing moved from `omega-editor-v2-3d.js` to
`api/_lib/editor-v2-component-cost.js`, using the existing editor cost book.
`api/editor-v2-component-cost.js` authenticates and checks the estimate
entitlement through package-access before returning a figure. The card
shows an unavailable/sign-in message instead of silently pricing locally.
`test:editor-v2`, `test:editor-v2-3d`, and `check:editor-v2` cover the combined
branch. This remains a review preview: saves are browser-local; permit/SLD
hooks need their separate workstream, and browser screening thresholds still
need the broader server-side screening integration before production.
Browser verification also fixed the obstruction hatch path (Canvas restore
restores clipping, not the current path), marked missing terrain as flat,
and pinned 3D beside Outputs/Run so it stays visible without ribbon scrolling.
The experience registry marks editor-v2 present but previewOnly: direct review
URLs work while saved-project links keep the canonical editor. Presence alone
must not redirect a saved Firestore project into a browser-only draft editor.

## 2026-10-17 — Separate Site Plan customer trial

Site Plan is a separate `siteplantrial` tool at `/editor-v2`. It does not
replace Site Map, and the experience router remains previewOnly. The projects
list sends only `editor: 'v2'` records to it; the original editor remains the
route for all existing drawings. No old editor files or projects are retired.

Workspace saves use the signed-in Firebase token and the existing `projects`
rules. New records use a create precondition (never overwrite an existing ID);
updates use a transaction and `savedBy.at` revision, preserve ownership/JDA
rosters and lifecycle fields, and refuse non-v2 drawings. Local saves remain
available. The separate permit/SLD branch (#359) supplies review sheets and
PDF/DXF outputs from the same document.

Prime receives the saved ID, address, coordinates, org and editor version; its
return link preserves the trial editor. Marketplace submission uses the
existing fin_profiles/fin_projects rules and a deterministic listing ID. A
repeat updates descriptive fields only, preserving awards, offers and status.
The UI requires a deliberate marketplace submission; a save is not a listing.
BOM quote requests use `/api/rfq`, with vendor routing and Logic order creation
on the server. Only published catalog matches become orders; unmatched lines
are reported. Trial feedback is stored on the existing project, not a new
collection. The workspace and marketplace test doubles never write live data.
## 2026-10-17 — OMEGA journey integration preview

Design-to-order routing remains in `api/_lib/design-order.js` and
`api/_lib/design-place.js`. No pricing, dispatch or eligibility math moved into
the browser. Plant and Accounting render the existing server-computed
`office-stage.path()` through `OmegaLogicTheme.pathBar`. Plant receives only
step/state/label/position, without financial amounts or action permissions.
See `docs/OMEGA-JOURNEY-QA.md` for fixture scope and verification limits.
Trial navigation is also preserved from both workspace dashboards and the
project list, while all classic records retain their original routes. The
trial is appended to the tool catalog so existing starter ordering stays put.
Guided-build, optional 3D configuration, and tile proxy calls now authenticate
and check package access before producing work or using the tile key.
The trial output panel now accepts verified electrical and sheet details,
marks those changes dirty, and retains them in the saved document. Closing
and immediately reopening Outputs no longer loses its export session. A
Chromium check exercises workspace save/reopen, these inputs, and downloads
a real permit PDF using isolated fixtures. Site qualification decisions also
survive project restore. No classic editor source was changed.

## Site Finder listing catalogue goes statewide (2026-12-08)

Tommy: "all the building listings in the state of illinois … if they are in
comed or ameren territory and the avaiable load capacity on that site, and if
the site is for sale or lease". The catalogue was one county, for sale, 10,000
rows, ComEd only.

- `api/_lib/site-catalog.js`: a lease listing (`/lease/properties/<n>/`, id
  `crexi:lease-<n>`) is accepted and its sale/lease standing is read off its own
  address, never off the file; `MAX_ROWS` 20,000 (400 page documents, one
  Firestore batch); `merge()` adds a second file's listings to the snapshot
  held (`import` with `append: true`), because one request carries about 4 MB.
- `api/_lib/geocode-listings.js`: the acceptance box is Illinois, not Cook
  County and its neighbours.
- `api/_lib/utility-attribution.js` (new): names the serving utility for a
  matched row ComEd's map had nothing for, through `utility-territory.js`.
  It reads NO Ameren capacity: the registry holds Ameren's maps to single
  lookups a person asks for, never a bulk pass. The worker runs it after the
  circuits (`logic-worker.js`).
- `api/site-catalog.js`: `utilities` (staff) and `export` (any member of the
  workspace): every row with utility, circuit, published capacity, queue,
  available kW and the listing's link, 5,000 rows a part.
- `clearsky-sitefinder.html`: *Export all listings*, *Add to the snapshot
  already imported*, the lease link and rate and the named utility on a card.

Held by `tests/site-catalog.test.js` (`npm run test:sitecatalog`). NOT run
here: `npm run test:sitefinder-ui` (no Chromium in the session that wrote
this); run it before merging. `scripts/prepare-site-catalog.js` is unchanged
and still Cook County, for sale, one workspace.

## A workspace owner or administrator loads its own listing snapshot (2026-12-08)

Tommy, from a Solela login: "i need the sites to be loaded … into this system".
`api/site-catalog.js` `import` and `geocode` were ClearSky staff only; they now
also take an owner or administrator of the ACTIVE workspace acting in its own
workspace (`admin.clientAdmin`). The file is validated exactly as before and
names no circuit, owner or score. A plain member still only reads and exports;
`details`, `circuits` and `utilities` stay with staff and the worker. The search
answer carries `canManage`, which is all the page's import panel follows.
`tests/site-catalog.test.js`. NOT run here: `npm run test:sitefinder-ui`.

## The listing catalogue publishes a group of pages at a time (2026-12-08)

The first statewide load (10,503 listings, 211 page documents) imported, and
then every "Match remaining locations" round answered 504: `publish()` and
`catalog()` read each page document in turn (once to check, once to read
back), which with 200+ pages is the function's whole 60 seconds. Both now
read `GROUP` (40) pages together, and each group's writes are their own
batch. A version's pages are still written before the manifest, which is set
last in its transaction, so a half-written version is never served and a
retry finds its pages already there. `tests/site-catalog.test.js`.

## Every imported listing on the Site Finder map (2026-12-08)

Tommy, with 10,503 listings loaded and a page of them drawn: "get all the
sites pins on here … im not seeing the whole 10k plus sites".
`api/site-catalog.js` `pins` hands the whole snapshot as bare dots (id,
position, sale or lease, available kW, approximate, circuit standing; no
address, price or owner; any member), and search takes `id` to open one
listing. `clearsky-sitefinder.html` draws them as canvas dots under the
page's own pins ("Imported listings" in the map key, on by default), coloured
by the hosting-capacity key from the server's figure; a dot opens its listing.
`tests/site-catalog.test.js`. NOT run here: `npm run test:sitefinder-ui`.

## The Site Finder ledger badge follows the ledger (2026-12-08)

A Solela owner's session read LOCAL ONLY while a fresh listener on
`capacityAllocations` answered from the server and a second `L.attach` came
back shared at once. Two faults in `clearsky-sitefinder.html`: the badge was
only ever set to "Shared ledger" by the first attach's callback, so a ledger
that dropped to local for a moment and came back left the badge red; and a
first attach that never got its server answer was never asked again. The
badge now follows `L.mode()` both ways (`sharedMode`), and a signed-in
session that is local with nothing refused re-attaches, twice at most. The
cause was then found in the console: `loadOrgPricing()` and `loadOrgFeeds()`
read a bare `db` that exists only inside the sign-in handler, so
`attachNow` threw `ReferenceError: db is not defined` before it reached
`L.attach`. Both now read the handle the handler stores (`LEDGER_DB`). NOT run here:
`npm run test:sitefinder-ui`.

## Crexi pins on their own lot, rated, and opened like any other site (2026-12-08)

Tommy, on the Solela portal's Site Finder with the 10,503 Illinois listings
loaded, 62 Rich Road in DeKalb sitting on the road: "the pins on the map …
are not accurate for the crexi listings and i want them to come up like the
other listings we have … they need to be 100% accurate … be able to be
clicked on like the other property cards and they need to show the accurate
energy rating based on the data that is pulled from the comed hosting map";
then, of the bubbles that showed a rating only in one county: "we need
energy ratings for every site".

Three causes, three fixes, all server-side but the drawing.

**The pin.** A Census match is a point measured along the street centreline;
for land it is routinely the wrong lot. `api/_lib/parcel-locate.js` (new) asks
the COUNTY for the record whose site address is the listing's, checks it
(number, street, direction, type, town or ZIP, and that it is where the
street match put the street) and moves the pin: **on the parcel** (inside the
polygon; Cook from the Assessor's open data, address → PIN → the parcel's own
coordinates), **at the county's address point** (the 9-1-1 register, on the
building), or **between its two neighbours' lots** when no record carries the
number (1815 between the lots at 1813 and 1817, same street, same side, both
confirmed). Each row says which, with the county and the parcel number
(`geocode.precision: 'parcel' | 'address' | 'between'`, `county`, `pin`,
`streetMatch` kept). The parcel layers are `omega-parcel-sources.js`'s; the
file adds which FIELDS hold the site address (`ADDRESS`, 11 counties) and
`REGISTERS`, 20 county and city address layers that list does not draw
(Will, DeKalb, McHenry, Kendall, Kankakee, Madison, Sangamon, Rock Island,
Tazewell, McLean, Jackson, Whiteside, Henry, Macoupin, Effingham, and the
cities of Champaign, Danville and Rochelle). No guess: no house number, two
places with one address and nothing to tell them apart, one neighbour only,
a county with no public address layer: the row keeps its street position and
says "street position, not the lot". A moved pin drops the circuit read at
the old point. `finishMatching` runs it after the Census pass in the same
call and the five-minute worker picks up a catalogue that is not
`parcelsDone`; `reset:'parcels'` asks the counties again.

**The rating.** The server asked ComEd's layer 75 alone (the circuit within
46 m), so a listing off a mapped feeder had no figure, where the browser's
own probe walks 75 → 74 → 73 → 72 → 71. `api/_lib/circuit-attribution.js`
now walks the same ladder (`LADDER`, `VERSION` 3; `comed-service.js`
`pointQueryUrl(…, 0)` is the point-in-block read) and records the grain:
`circuit.layer`, `addressResolved`, `grain`. A block reading is the best
circuit in the block, said so on the card, the drawer, the pin and the
export; it is never passed off as the feeder at the address. Rows the first
ladder left empty are asked again (`circuitsLadder` on the manifest). The
finer block layers have holes INSIDE the territory (3510 W Belden Ave,
Chicago: nothing on 74, a circuit on 73), so an empty one settles nothing;
the township layer tiles it, is asked right after 74, and a point empty
there is outside ComEd for three requests, not five. Listings outside ComEd have no published figure and say whose
territory they are in, as before.

**The map.** `pins` now carries `[7]` (1 on the parcel, 2 address point, 3
between lots) and `[8]` (0 = block reading). `clearsky-sitefinder.html`:
once 250 or fewer listings are in view each is the SAME bubble every other
site wears, reading the kW left on its circuit (a dash where none is
published); zoomed out they stay dots. The dots moved to a pane of their own
above the capacity, parcel and solar canvases (the topmost canvas is the only
one a click reaches) and no longer bubble their click to the map, which had
dropped an analysis pin beside the listing. A click opens the listing's card
at the head of the list the rep is working, selected, drawer open: it no
longer switches tab and replaces the list with one row. The card and drawer
say where the pin came from and how the capacity was read.

Not 100%, and the page says which: on the 10,503 rows the county pass was
run against the live county services before shipping (figures in the PR).
What stays a street or ZIP position is a listing with no house number or an
intersection, a county that publishes no address layer (Williamson,
Franklin, Urbana, most of rural Illinois), and an address no county record
carries or brackets.

`tests/parcel-locate.test.js` (new), `tests/circuit-attribution.test.js`,
`tests/site-catalog.test.js`, `scripts/test-sitefinder-ui.js` (run here,
Chromium). After deploy the live catalogue is finished by **Match remaining
locations** (it now loops until the counties are asked) or by the worker on
its own; circuits follow for every pin that moved.

## The Site Finder map and card read as the phone app's do (2026-12-08)

Tommy, with the phone app (`portals/sitefinder-app`) beside the desktop map,
which was three hundred white "—" bubbles stacked on one another: "i like the
way the app shows the sites power scores, and really thats what the map here
should show … the user experience and the ease of use has to really be
consistent so that this tool can be used by any user not just me and be
understood and not clunky or basically not something that is glitchy".

`clearsky-sitefinder.html`, presentation only; no figure is computed
differently.

- **The pin is the app's pin**: a teal pill reading the kW left on the site's
  circuit, written as the app writes it ("4,330 kW"), navy when it is the
  site being looked at. It read the battery size, which needs a load nobody
  has for most sites, so the map was dashes over circuits with megawatts
  free. The desktop keeps its tail, which lands the pill on the lot.
- **No figure, no pill**: a site whose circuit is not read yet, or that has
  none published, is a quiet grey dot on the point (a dashed ring for a ZIP
  centre) with the reason in its tooltip and on its card. Every pill on the
  map reads a kW figure.
- **The card is the app's card**: the address first (still the satellite
  link) with city, type and size under it, what is left on the circuit as a
  pill beside it ("700 kW free", "No capacity", "Area pin", "No published
  circuit", "Circuit not read yet", and the desktop's own "You hold this"
  and "No utility mapped"), then three tiles: Energy score, Battery, Asking.
  The big score box, "— kW deliverable / No load or circuit data" and the
  "Available hosting Unknown / Selected battery Not sized" pair are gone from
  the card; the drawer still leads with the energy assessment. The asking
  price is in its tile and no longer repeated beside the Crexi link.
- **The drawer's header** carries the same pill in the app's long form
  ("700 kW available on L900"), and its energy block no longer reads "— kW …
  limited by the circuit" beside "Ceiling from the wire 700 kW": with no
  load on file the screening size is the circuit's ceiling, as its own note
  says and as the card shows.

Not changed: a county-parcel site still gets its circuit in the browser at
street zoom or when its card is opened (imported listings carry theirs from
the server at any zoom), and pills may overlap where sites are close, as in
the app. `scripts/test-sitefinder-ui.js` (run here, Chromium).


## Site Finder app: staff read ClearSky's name in the header (2026-12-09)

Tommy, of the phone app's header reading "chileasing.com" under Site Finder:
"make it not say chileasing and say ClearSky Energy Solutions on the top
there". `portals/sitefinder-app/index.html` `topLabel()` is the header's
second line: ClearSky staff read "ClearSky Energy Solutions"; a client's own
people still read their workspace. Paint only: `ST.org`, the workspace every
request carries, is unchanged, and Account still names the client workspace
staff are working in. Not run here: `scripts/test-sitefinder-app.js` (needs
Chromium); its rep is a client's, so its header assertion is unchanged.

## Listings in every area search, territory tags, and an export that says how to reach a site (2026-12-08)

Tommy, of the Solela Site Finder: "if i dont have the improted crexi listing
clicked on the legend to reveal, the sites should still popup like all the
other sites when i do search this area"; "consistency is key"; "in the export
more ways to get the crexi address for the listing and the contact details on
the sites"; "marks or tags anything in PJM territory or ComEd territory … a
tag collumn so we cna prioritize sites".

- **Search this area returns the imported listings in it**, as the same cards
  and the same kW pills as the property records, whether or not *Imported
  listings* is ticked in the map key (that switch draws the WHOLE snapshot as
  dots; it never decided what a search finds). `clearsky-sitefinder.html`
  `loadAreaListings` asks `/api/site-catalog` once per search with the map's
  box (`bbox`, `sort: 'capacity'`: the server's first 250 by what is left on
  the circuit), `mergeAreaListings` puts them in `ST.rows` (flagged
  `areaListing`) at the end of `ingest()` or when they land, and the header
  says how many came from the snapshot, that more than 250 are in view, or
  that the listings could not be read. A property source that fails or has
  nothing in view no longer blanks them; a tenant with no property source
  gets its listings too. Since the map draws every listing set (#449,
  2026-12-09), the area is asked once per set the map draws (`mapSetKeys()`),
  a listing held in two sets is listed once, a set with no catalogue is an
  empty answer, a set that did not answer is said beside the rest, and the
  area is asked again when the legend narrows the map or the server names a
  new set (`reaskAreaListings`). Every filter, the sort, the star and the export
  treat them as any other row. Outside ComEd the list is #455's
  (`listingsInView`, the workspace's listings alone): it drops this search's
  listings and what was asked, so neither a late answer nor a changed set puts
  an in-territory view's listings into it. A parcel pass that moves a pin
  marks the capacity read to come back (#455's `readsDone=false`) beside
  this branch's `parcelsPass`.
- **Territory tags, one rule** (`api/site-catalog.js` `tagsOf`): `ComEd` where
  ComEd's own hosting map answered for the row or the utility pass named it;
  the wholesale market (`PJM`, `MISO`…) only where the SERVING UTILITY decides
  it (`omega-iso-market.js`, basis `utility`). A state's default is never a
  tag (Illinois is split), and a row whose utility nobody has read says
  nothing. Every row a list hands back carries `tags`; `select()` takes
  `tag`; a pin carries the bits at `[10]` (1 ComEd, 2 PJM; `[9]` is #450's "read from its own utility" mark, so a listing another utility answered for is tagged by that utility's market). On the page
  `siteTags(r)` reads the server's tags for a listing and applies the same
  reading to a property record (a matched circuit is ComEd's; sample data and
  a rep's own imported sheet are never tagged), the card and the drawer wear
  the chips, and the new **Territory** filter (Any · ComEd · PJM) narrows the
  cards, the listing dots and, through the server, the listings table.
- **Both exports say how to reach the site and its people.** The top bar's
  Export (`clearsky-sites.csv`) had no state, ZIP, listing link or contact at
  all and threw on a row with no owner; it now ends with `tags`, `state`,
  `zip`, `full_address`, `on_market`, `asking_price`, `lease_rate`,
  `crexi_link`, `crexi_listing_id`, `google_maps_link`, `listing_seen`, the
  owner's phone, email and mailing address, and three contacts with their
  roles: the SAME list the Call sheet shows (`callContacts`). *Export all
  listings* (the server's `exportRows`) gains `Tags`, `Full address`,
  `Property subtype`, `Crexi listing ID`, `Google Maps link`, the headline,
  the listing firm, up to three brokers (name, firm, phone, email), any other
  number or address printed on the page and the day it was captured. No
  column already in either sheet moved. A cell of somebody else's text that
  starts with `= + - @` is written as text (`csvText`).
- **Honest limit:** the list import carries no people. A listing's broker
  columns fill only once its Crexi page has been captured (the staff
  bookmarklet → `detail`); until then they are blank, never guessed, and
  Crexi masks most phone numbers behind its own button.
- Also on #440's branch: `tpricesite.js` and `tstar.js` read two places in
  the page by shape, which the listing-pin layer had moved; same behaviour,
  written so both read what they were written for. And the data check
  `freshness.comed-service` had failed on `main` since December began: it
  expected a new ComEd service name every month, and ComEd publishes one
  when it updates (JUN2026, then SEP2026). `comed-service.js
  SERVICE_CONFIRMED` is the day the service was last asked (2026-12-08:
  SEP2026 answers, no later name exists) and the check accepts a name behind
  the calendar only while that reading is under 45 days old.

Held by `tests/site-catalog.test.js` (tags, the `tag` filter, pin bits, both
sets of export columns) and `scripts/test-sitefinder-ui.js` (the key switched
off, Search this area, the listing's card, pill and drawer; the chips; the
Territory filter; the downloaded sheet read back cell by cell).

## Site Finder pins: two more county registers, a unit's own point, and a second location pass (2026-12-09)

Tommy, with a screenshot of 1125 S Main Street H, Lombard, its pin on South
Main Street: "again make sure that the pins are accurate". The Census point
was street-interpolated, 190 m from the storefront; DuPage's parcel layer
holds the shopping centre as one lot under another number, so pass 1 found
no record and left the row on the street.

`api/_lib/parcel-locate.js` (the ONE locator; `PASS = 2`):

- **DuPage County's address register** (`dupage-points`, 392,226 points, one
  a unit) is asked after its parcel layer, and **Cook County's address
  points** (`cook-points`, 1,376,187; the county's open-data copy, because
  its map service does not reliably answer; last edited 2024-03, said in the
  module) after the Assessor. An address point is the building, never the
  road, and is called an address point, never a lot.
- **A unit is its own point** where the register keeps one: `parse()` now
  returns the listing's `unit`, and the point with that unit is the pin,
  else the building's own point; the row says "unit H". A unit the county
  does not record is never guessed at.
- **Between two neighbours' lots no longer ends the search**: the guess is
  held and the later sources are asked for the address itself.
- **Addresses read more ways**: units as listings write them (`Gu-1`,
  `p512`, `Abc`), a town after a comma, a numbered highway as ONE name
  (`Us-20` = `US HIGHWAY 20` = `HWY 20`, asked by its number; the number was
  being dropped as a unit), `St.` = `SAINT`, a cut-short direction (`PKWY
  WES`) still a direction, so the other end of a parkway is refused.
- **The street as the Census reads it** (`censusForm`): when the listing's
  own wording finds no record, the county is asked in the wording of the
  Census match that placed the row, under the same town, ZIP and distance
  checks, and the row says so (`geocode.askedAs`). Only another wording of
  the same street: a shared word, and a number in one name is in the other
  (the Census put "705 Illinois Route 157" on Illinois Ave; refused, pinned
  by a test).
- **A numbered pass.** Each row carries the pass that tried it
  (`geocode.parcelPass`); a row an earlier pass left on the street, an area
  centre or between two lots is asked once more, one on its parcel or its
  address point never. `api/site-catalog.js` stamps `parcelsPass` on a
  finished manifest, `nextCatalogueToMatch` re-opens a catalogue finished
  under an earlier pass (the 5-minute worker does it unasked), and `select()`
  answers `locationsOwed` so the page's **Match remaining locations** is
  live. The first source's error is the one reported.

On the Illinois snapshot (10,503 listings, 10,255 located), run from a laptop
against the live county services: **765 pins moved onto a county record**
(345 by Cook's address points, 49 by DuPage's, 69 by the Census wording, 302
by the better reading), median move 43 m, 175 by more than 100 m, 50 by more
than a kilometre (area centres, mostly). On a parcel or an address point:
5,863 → 6,622 (64.6%); between two lots 292 → 140. Still not on a county
record: 3,493, of which 1,200 have no house number in the listing and 1,055
are in a county that publishes no site address; their cards go on saying
"street position, not the lot". Considered and left out: Chicago's building
footprints (the city's open copy is from 2015).

The live catalogue moves when the worker's next passes run after deploy, or
at once from **Match remaining locations**; a moved pin loses its circuit and
the circuit pass reads it again where it now is.

Held by `tests/parcel-locate.test.js` (the Lombard unit, the held guess, the
numbered pass, the Census wording and its refusals, highways, Cook's points)
and `tests/site-catalog.test.js` (`parcelsPass`, the re-opened catalogue,
`locationsOwed`).

## Site Finder: the other utilities' hosting capacity maps are drawn (2026-12-10)

Tommy: "The hosting capacity maps for the other states and utilities that are
not ComEd are not showing up ... copy the same strategy we did with ComEd".
Listings outside ComEd already carried their utility's reading; the map layer
itself drew ComEd only. New: `api/_lib/hosting-layer.js`, `api/hosting-layer.js`
(GET, the national door's gate, in `vercel.json`), `omega-hosting-layers.js`,
wired to the Site Finder's existing "Hosting capacity" checkbox with its own
legend line (`#lgNat`). Server-side by the IP rule: the registry stays the one
place a service or a field is named. `docs/HOSTING-PJM.md` (*The maps, drawn*)
has the design, the live reads and which utilities are in PJM.
`tests/hosting-layer.test.js` (in `test:sitecatalog`),
`scripts/test-sitefinder-ui.js` (run here, Chromium, with a local Leaflet).
The phone app (`portals/sitefinder-app`) draws them too, since the same day
(Tommy: "now do the phone app"): its Capacity switch turns both layers on and
off, the map note counts both and names the other utilities as the server
does, and ComEd's "nothing here" is not said over a drawn map
(`scripts/test-sitefinder-app.js`). Not done: BGE, PECO and Dominion stay
unwired for the reasons in the doc.

## Site Map and Omega Maximus: siting a battery, the ground it stands on, and the image of it (2026-12-29)

Tommy: "make sure that our site map editor including the new version can keep
up with [Glint Solar] ... when I place a battery down it needs to allow me to
modify the size of the security perimeter like it used to etc and that it is
properly sized ... the same for when I do a 3d model ... the parcel mapping
and build able area needs to work perfectly"; "make sure the 3d imaging works
perfectly when we render it"; "we need to be able to edit the concrete pad
area under the BESS as we may not need it or it may not need to be that big";
"there is the version 2 we were building make sure you update both
environments". Both editors were changed; nothing was ported between them.

**Site Map (`editor.html`).**

- *The battery panel opened where nobody could see it.* `_asmPlacePanel`
  measured every child of `#sc` as a toolbar above the panel; on a live map
  the map layer and the element layer fill the canvas, so the panel's top was
  put at the foot of the canvas with about 2 px of height. Layers are no
  longer measured as chrome. That is why the fence and bollard controls
  "disappeared".
- *The concrete pad is the person's.* The panel has a Concrete pad section
  (`_asmPadSection`): a switch (`_asmPadToggle`, `sh.noPad`), length and width
  (`_asmPadSize`, `sh.padCustom`: `_asmReflowPad` then leaves it alone), a
  margin (`_asmPadMargin`) and Fit to equipment (`_asmPadFit`). The place
  dialog asks the same three things before the unit is placed (`#pad-conc`,
  `#pad-conc-mg`, `#pad-fence-clr` → `opts.pad`, `opts.padMargin`,
  `opts.fenceClear`). With no pad, the battery is the handle that moves the
  whole assembly (the pad was).
- *A grid of batteries is spaced by the yard that is drawn.*
  `_doPlaceBesPadGrid` estimated a cell from the unit's length with the gear
  in a row; the gear is drawn in a column, and the pad margin and a typed
  fence clearance were not in it, so at a 20 ft clearance each yard stood
  about 4 ft inside its neighbour's fence. One unit is placed, measured and
  taken off again, the rest are spaced by that yard plus a 6 ft gutter,
  centred on the click, as one history step.
- *The panel follows undo and redo* (`_asmPanelSync`, called from the redo
  module's `paint()`): it went on showing the pad size, pad switch and fence
  clearance that had just been taken back.
- *No slab is invented.* `_sPadDims` drew the structural pad detail at
  26.5 × 16.5 ft when the unit had no pad; it is drawn to the equipment's own
  extent and the sheet says no pad is drawn. The BOM's "Concrete pad (if not
  integrated)" lot is now the drawn pads, counted, in square feet; no pad
  drawn, no line; a job with no battery on the drawing keeps the allowance.
- *Buildable Area.* The perimeter setback was the layout engine's 25 ft for
  every parcel with nowhere to change it. It is typed on the panel and kept
  on the traced boundary (`buildSetbackFt`; a shape field, so no change to
  `saveProject()`'s allowlist or the rules). A battery's yard (to its fence,
  else its bollards, else the equipment) is spent ground; a yard standing in
  the setback or an exclusion is said. A lot under 10 acres reads in
  hundredths of an acre and square feet. A battery inside a Design Site
  compound stays the compound's ground.
- *The parcel record is the site boundary.* View › Parcel Lines found the lot
  and drew it, and the boundary still had to be traced over it by hand.
  `OmegaParcels.useAsBoundary()` (`pcUseAsBoundary`; offered on the Buildable
  panel when no boundary is traced) places the record's own corners through
  the live map's projection as ONE polyline tagged the site boundary
  (`OmegaSiteRoles.tag`), replaces the previous one, never carries the owner,
  and says it is the county's record, not a survey.
- *The render.* `siteFacts()` reads each battery's pad, fence and bollards off
  the drawing, and the prompt never adds a pad or a fence the view does not
  show. A second render no longer wipes the first: the dialog keeps the last
  eight results of the session (`OmegaRender.results()`), each with its own
  download.
- Also: input font sizing only on coarse pointers; long scale bars
  (1,000 / 2,000 / 5,000 ft); short labels on small parts.

**Omega Maximus (`editor-v2.html`, `omega-editor-v2-*.js`).**

- *Site protection on a unit* (`omega-editor-v2-doc.js` `PROTECT`, `padOf`,
  `guard`, `syncGuards`, `protection`): a concrete pad (on or off, margin, or
  a size by hand), a security fence at a typed clearance and bollards, on
  Properties. They follow the unit when it moves, copies and pastes; they are
  drawn in plan, on the DXF, the PDF and the sheets, and stand in 3D (slab,
  7 ft fence, bollards). The takeoff counts them (`counts.pad`,
  `counts.bollard`), which `/api/cost-rollup` already priced.
- *Buildable area* (`omega-editor-v2-buildable.js`, the Site tab): the lot,
  less the setback (typed, on the document), less the obstructions, less what
  is placed, less ground steeper than a typed limit (USGS 3DEP, the grid the
  3D view already reads), each on its own line with the net in acres and
  square feet, and shaded on the plan.
- *Presentation image* (`omega-editor-v2-render.js`; the 3D view's top bar):
  the 3D view as it is framed becomes a photo-real image through
  `/api/render`, from a prompt built from the scene (never a pad or fence the
  drawing does not have), stamped ARTIST'S IMPRESSION, with the session's last
  eight results. One call at a time, never retried on a timeout.
- **`/api/render`'s gate:** a packaged workspace needed Omega Plans
  (`plansets`). It now passes with Omega Plans OR Omega Maximus, because the
  button is on Maximus's own 3D view. Legacy plans are unchanged. Who gets
  the AI render is a commercial decision, and Tommy made it before the merge
  (2026-12-29: "Keep the AI render in Maximus"). The rule is one place,
  `entitled()`.

Held by `scripts/tests/tsitemapsiting.js` (Site Map, the page's own code cut
out of it), `scripts/tests/teditorv2protect.js`, `teditorv2render.js` (in
`test:editor-v2`), `scripts/test-package-admin-producers.js` (the render gate)
and `npm run check:editor-v2` (the pad, fence, bollards, buildable card and
presentation image in Chromium).

Not done, said plainly: the AI image was exercised against a stand-in for the
image service, never the real provider, from here; the county parcel services
and Google's map are not reachable from the build machine, so Parcel Lines was
exercised with a planted record on the map double; Site Map samples terrain
and has the ISO 9613-2 noise model, but its Buildable Area does not take
steep ground out (Omega Maximus's does, and has no noise model); a check of
NFPA 855 separation between units and a cut-and-fill estimate are not built
in either editor; the Site Map and Omega Maximus guides were not retaken.
