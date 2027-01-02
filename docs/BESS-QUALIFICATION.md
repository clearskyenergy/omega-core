# The battery study and the three gates

Tommy, 2026-12-27, of a developer's lead-qualification template (a tracking
board and a three-gate workflow for battery sites): "I need the battery
feasibility 0 study to do this. I need it to be able to go through all this
qualifications … it needs to use all the APIs and data we have from grid atlas
and from site finder and the parcel information … if there is missing data go
find it and make it work so that we can get through these gates"; and: "from
the site finder we would do the feasibility study and then this data would be
sent to Monday and we could if we approve a site send it to Monday and track
it and it would input all this data".

## The flow

1. **Find a site** in the Site Finder (`clearsky-sitefinder.html`).
2. **See whether it has capacity**: the card and the panel carry the circuit
   the serving utility publishes at the site (the national hosting door).
3. **Battery Feasibility 0 (the three gates)**, a button on the site's card
   and in its CRM panel. `POST /api/site-catalog`
   `{ action: 'feasibility', level: 0, scope: 'bess' }` reads every source at
   the site's point at once and answers a study with ONE case (the battery)
   and `qualification`: the three gates, a verdict, and the row for the board.
4. **The study opens as pages** (print makes the PDF): the verdict, Gate 1,
   Gate 2, the Final Gate, the rules the gates are read against, and the
   study's own pages (site review, utilities, test fit, data gaps).
5. **Approve and send to Monday.** A dialog on the page shows what would be
   written; approving stars the site if it is not starred, makes ONE item on
   the workspace's board and posts the reading on the item's thread.
6. **Tracked.** The site's card and panel carry "On Monday", the verdict and a
   link to the item, and the pipeline's log says who sent it. A later study is
   sent to the same item.

Nothing is stored by the study itself: the readings are taken when it runs.
What a send keeps is on the site record (`tracker`, the log row) and beside
the connection (below).

## The gates

`api/_lib/bess-qualification.js` is the ONE judge (pure, server side). Each
check gets one of five words, the platform's honesty rule:

| Word on the page | Means |
|---|---|
| Pass | A reading that can answer the check's own question; it still says who confirms it |
| Conditional | Read, and something a person has to clear |
| Fail | A figure that was READ fails the check. Never the utility's published capacity: see *Never a No-Go from hosting capacity alone* |
| Evidence needed | A document or a decision only a person produces; the public record says what it can meanwhile |
| Not read | The service did not answer. Never a pass, never a zero |

**Gate 1: Lead & Site Qualification** (fifteen checks)

| # | Check | Read from | Still a person's |
|---|---|---|---|
| 1 | Utility capacity maps | The utility's published circuit at the point (national hosting door), the nearest substation (Grid Atlas) | The pre-application report |
| 2 | Space inside the setbacks | The parcel's outline, FEMA's buildings, the clear ground (`assess-space.js`) at the fire code's clearances, and at the statute's setbacks where one applies; community places from OpenStreetMap | The site plan |
| 3 | Underground facilities | Pipelines, power lines and rail mapped on or beside the lot (OpenStreetMap), gas transmission nearby (Grid Atlas) | The one-call design request, the survey's easements |
| 4 | Fire hydrant within 400 ft | Hydrants and other fire water mapped around the lot (OpenStreetMap) | The fire marshal; a hydrant not on the map |
| 5 | Fire truck access | The lot's public road, its class, lanes, surface, mapped limits, how deep the lot runs, the nearest fire station (OpenStreetMap) | The fire marshal's access review |
| 6 | Permitting blockers and timeline | The zoning tracker's measures for the lot's OWN jurisdiction; the statute's clock where one applies | The jurisdiction's confirmation |
| 7 | Zoning | Who zones the lot (Census boundaries), the parcel's zoning where the record carries it, the statute | The zoning determination in writing |
| 8 to 11 | Plat, title survey, topo survey, geotech | What the public record says meanwhile: the parcel record, terrain relief (USGS), the soil survey (USDA) | The documents |
| 12 | Environmental study needed | Flood, wetlands (inventory), hydric soil, mapped streams, EPA's register near the lot | The Phase I |
| 13 | Grounding study needed | The soil survey, the battery's size | The study |
| 14 | Property ownership | The parcel record's owner of record | Title |
| 15 | Rent and site host terms | Nothing | Everything: the terms are the workspace's own |

**Gate 2** (the analyst's design review; the site-fit parameters and the known
zoning, permitting and design items for the jurisdiction) and the **Final
Gate** (aerial review, the paid ZPD report, the construction estimate, the pro
forma, the utility application and its first fee) are people's work. The study
lists what it already knows for each (the jurisdiction's known items, the
statute's figures, the utility's published fees as reported) and marks every
one Evidence needed.

**The verdict** is never a plain Go. `Conditional Go` is the furthest a first
screen reaches. `No-Go` is given only when no enclosure fits a lot that was
read whole. `On Hold` only when a moratorium is reported in force in the
lot's OWN jurisdiction. `Active / Screening` when capacity or the lot was not
read, **or when the capacity that was read is under the floor**.

**Never a No-Go from hosting capacity alone** (2026-12-29, the owner's rule:
hosting capacity is verified manually first). Until that day a capacity
figure READ under the floor was a No-Go; 480-484 W 16th St in Chicago Heights
was ruled out that way on a circuit ComEd publishes 790 kW of net load
capacity for (`docs/HOSTING-CAPACITY.md`, *ComEd's fields, confirmed*). Now:

- The capacity check is **Conditional**, never Fail. It says what the map
  shows, that a published map is an estimate, and what clears it: the
  utility's own hosting-capacity map at the address, then its
  pre-application report on the circuit.
- The site's verdict is `Active / Screening` (key `verify`): it stays in
  intake on the board, and the first next step is that verification. The
  full study's headline for the same case is "Under review: verify with the
  utility".
- **Which side is judged.** Where the Site Finder sizes a battery on the
  load side (`listing-circuit.js LOAD_SIZED`), the check is judged on the
  load capacity and says the generation side beside it: none free reads as
  a battery that does not export, or limits its export, up to the load
  capacity, with export needing the utility's study; less than the load
  side holds an exporting battery to that; not read is said as not read.
- `VERSION` is 2 from this rule, so a study made under the old one can be
  told apart.

**Whose rules.** Illinois's county siting statute (55 ILCS 5/5-12024, in force
2026-06-01) reaches land a county zones and not a municipality, so the judge
first settles who zones the lot (Census incorporated places and county
subdivisions) and applies the statute's setbacks and clock only there. A
municipality's own zoning controls. A tracker record is the lot's only when
its jurisdiction matches by name AND kind (a village inside the township it is
named for is asked about, never assumed). The figures a check is judged
against are the model fire code and the statute as published (`CODE`,
`STATUTES`, `REFERENCE`, each with its source and the date it was read): the
code a jurisdiction adopted is the authority's own answer.

**What is never in core:** a developer's commercial terms. The rent, the lease
options, the programme's prices and its per-site maximum are the contract's
and the workspace's own. No check restates them and no board column that
carries one is written.

## What is read, and from where

Already in the study (Site Finder, Grid Atlas, the parcel): the utility's
published capacity through the national hosting door
(`docs/HOSTING-PJM.md`), Grid Atlas's substation, lines and gas pipelines, the
parcel (`api/parcel.js`), the lot's clear ground against FEMA's buildings
(`assess-space.js`), flood, water and fiber.

Added for the gates, `api/_lib/site-vicinity.js` (one read, seven parts, each
from its own public source, each "not read" on its own when its service does
not answer):

| Part | Source | Used by |
|---|---|---|
| Jurisdiction | US Census Bureau geocoder, boundary layers as the fallback | Who zones the lot |
| Around the lot | OpenStreetMap, one Overpass query | Hydrant, access, underground, streams, community places |
| Neighbours | FEMA USA Structures | Setbacks from residences and community buildings |
| Wetlands, and how much of the lot they cover (the inventory's own acres are the whole wetland's), with the share under a building on record | US Fish and Wildlife Service, National Wetlands Inventory; FEMA USA Structures | Environmental |
| Soils | USDA NRCS Soil Data Access | Geotech, grounding, environmental |
| Terrain | USGS 3D Elevation Program (five points) | Topography |
| Records | EPA facility registry (Superfund, brownfields, hazardous waste, toxic releases) | Environmental |

All seven are national, so a site anywhere in PJM is read the same way. What
differs by state is what the utility publishes (the hosting registry) and what
the zoning tracker holds: Illinois in full, and ten PJM states for battery
storage (`docs/ZONING-LEGISLATION.md`).

## The lot leads the battery and compute study too (2026-12-30)

6100 S King Dr's Feasibility 1 said "take the site on for the battery", in green, on a lot the same study measured with no
clear ground. The gates had judged the space; only the battery study read them. `feasibility.js lotFirst()` now takes the
gates' word into the study of the battery and compute, at both levels:

- **No enclosure on a lot not settled yet** (`verdict.noFit`): the battery, the two together, and compute where the clear
  ground has no room for the same enclosure, are `hold`, "On hold: no enclosure fits the lot as read", in amber, with the
  reason first and the lot to confirm as the first step. It is not a no-go. The deck still carries the draft design and says
  on each slide that rests on it that the lot comes first.
- **No enclosure on a lot read whole** (`verdict.key` `no-go`): the no-go.
- **The lot not measured**: a condition on the battery, said.

The two checklists take what the study read: the transmission line, the utility's published figure (hosting capacity, and the
capacity line where no voltage band was read: `grid-atlas-dd.js ckCapacityBand`, conditional and never a pass) and the mapped
gas. Each is asked about the equipment the study carries. The permitting slide prints the site review's own authority row.
`scripts/tests/tfeasibility.js` 4e holds it, with the deck's type sizes and table heights.

## When OpenStreetMap does not answer (2026-12-30)

Its public servers refuse a busy caller, and a study then read no road, no
hydrant and no gas. `api/_lib/osm-backup.js` is asked only after the map
failed, and every line names the record it came from:

| What | Record | What it cannot say |
|---|---|---|
| The lot's road, how deep the lot runs | US Census Bureau (TIGERweb) | Width, lanes, posted limits |
| Nearest fire or ambulance station | USGS structures, hosted by Esri (CC BY 4.0) | Which of the two it is |
| Hydrants | The department that owns them, where it publishes: Lake County IL Public Works, O'Fallon IL | Any other system's; none near is never "no hydrant" |
| Gas transmission pipelines | US EIA, hosted by Esri | Diameter, distribution mains; the distance is approximate |

Chicago publishes no hydrant layer, so a Chicago study without the map still
says "Not read" for hydrants. What crosses the lot, streams beside it,
community places and other fire water have no backup. EIA's own copy of the
pipeline layer no longer answers; Esri's hosted item says "Esri Master License
Agreement": legal sign-off before relying on it commercially.

## New Jersey's rules (2027-01-01)

The gates knew Illinois. `STATE_RULES` / `rulesOf` in
`api/_lib/bess-qualification.js` now hold what differs by state, and the
reference table is filtered to the lot's own state (every row where the state
is not known). In New Jersey:

- **Zoning is the municipality's**, a township included; a county measure is
  never said to apply to the lot by itself. P.L. 2026, c.84 (S3183, effective
  2026-09-09) makes storage a permitted use in certain districts on 10 or more
  acres: the check compares the lot's acres with it and leaves the district and
  the rest of the act for a person to read.
- **Interconnection is N.J.A.C. 14:8-5**: the pre-application report, the
  levels, their fees and study days.
- **The review** is the municipal site plan and the clocks of the Municipal
  Land Use Law; the dig notice is New Jersey One Call. The PE-stamp line that
  was Illinois's is printed only there.
- **Stormwater, wetlands and flood figures** (N.J.A.C. 7:8, 7:7A, 7:13) came
  from secondary reading and are marked "as reported". The statute, the
  interconnection rule and the land use sections were read at the source on
  2027-01-01.

Any other state keeps the general words. None of this is legal advice, and no
check can pass on it.

**What the state pays the battery** (the Garden State Energy Storage Program)
is judged by `api/_lib/state-storage.js` and carried on the qualification, in
its references and in the board's notes; the board's VPP column reads
Evaluating where the battery could be in it and No where it cannot
(`docs/STATE-STORAGE-INCENTIVES.md`).

## OpenStreetMap

Tommy, 2026-12-27, of https://www.openstreetmap.org/copyright: "Add this data
into the system". The study reads hydrants and other fire water, roads, fire
stations, pipelines and power lines, railways, waterways and community places
(schools, places of worship, day care, libraries, community centres) around
the lot, and the Grid Atlas's gas pipelines are OpenStreetMap's too.

`api/_lib/osm.js` is the ONE record of the credit and the licence, as read on
that page on 2026-12-27:

- The data is open under the Open Database License. Using it asks for a
  credit to OpenStreetMap that makes the licence clear; on a printed page or a
  PDF the address is written out.
- So the credit rides WITH the facts and only with them: on the reading
  (`around.credit`), the judge's answer and the study's answer (`credits`),
  under Gate 1 and with the study's notices on the pages, on the closing slide
  of the Feasibility 1 deck, and on the item's thread on the board. No fact
  from the map, no credit. A browser names the credit by its key; the server
  prints its own words.
- The platform reads the map when a study runs and keeps no copy of it. A
  reading that became part of a stored study is a few facts about one lot.
- OpenStreetMap is mapped by volunteers: what is not on the map may still be
  on the ground. A hydrant count of zero is said as "none mapped", and no
  check passes on an absence.
- The map's servers are not ours. The study asks the public Overpass servers
  through the Grid Atlas's one client, a query a site, and never
  OpenStreetMap's editing API. They are ONE list, `api/_lib/osm.js SERVERS`,
  with each operator's terms as read 2027-01-02: the first asked allows
  commercial use and asks for a donation; the second's policy is against use in
  commercial apps, and it is asked only when the first does not answer. A
  commercial volume wants a paid server or our own; the licence terms want the company's own legal read before they are
  relied on commercially.

Other pages that already used OpenStreetMap (address search, the Grid Atlas's
layers, the editors' buildings) print their own credit lines as they did; they
were not changed here.

## Sent to Monday

`api/site-tracker.js` is the door, `api/_lib/monday.js` the client and the
mapping, `bess-qualification.js BOARD` the ONE list of the pipeline's eight
groups and 58 columns.

- **Connect once.** An owner or administrator opens Settings, then Monday
  board, and pastes the board's address and a Monday API token (in Monday:
  your picture, Developers, My access tokens). The token is kept at
  `integrations/site_tracker/orgs/{org}`, a path no browser reads, sealed when
  `TRACKER_SEAL_KEY` is set, and never shown again. There is no
  deployment-wide token: a workspace reaches only what its own token reaches.
- **Set up the board** adds the groups and columns the board lacks and
  touches nothing that is there. A board built by hand works too: columns are
  matched by TITLE, never by id, and a value is written in the shape of the
  column's actual type.
- **Preview, then send.** The dialog lists what would be written, what the
  board lacks, and any label a status column would gain.
- **One item a site.** The first send makes it (or takes the one item of that
  name already on the board); later sends go to the same item.
- **A later send never overwrites a person.** A column is written only when
  it is empty or still holds what the last send left. The group a person
  moved the item to is left alone. The new reading goes on the item's thread.
- **What may be written** is held to the board's list on the server
  (`monday.clean()`): the row comes from the browser, so it is not trusted.
  The eight columns that are a person's (the owner, the analyst, the rent, the
  lease option, the estimate, the application's date and fee) are never
  written.
- **Board row (CSV)** on the study is the same row as a sheet, for a board
  that is not connected.

Vercel: nothing is required. `TRACKER_SEAL_KEY` (16+ characters) seals stored
tokens; `MONDAY_API_VERSION` pins Monday's API version (it is otherwise chosen
by the date).

## The partner portals

Wolf Industrial Partners' and Solela Capital's portals serve THIS page and
THIS API through their own middleware and only repaint it. Nothing is copied
into either repository: what is merged and deployed here is what their people
see.

## Tests

- `scripts/tests/tbessqualification.js`: the judge, check by check, the
  verdicts, the jurisdiction matching, the board row.
- `scripts/tests/tsitevicinity.js`: every parser on what each public service
  really answered (`scripts/_lib/vicinity-samples.js`, read 2026-12-27 at
  three lots in Aurora, Illinois), distances against an independent measure,
  failure kept apart from empty, the credit.
- `scripts/tests/tsitetracker.js`: the door and the client on a stand-in
  Monday (`scripts/_lib/monday-double.js`).
- `scripts/tests/tfeasibility.js`, `tfeasibilityrun.js`, `tzoningwatch.js`.
- `scripts/test-sitefinder-ui.js` (by hand, in Chromium): the whole flow on
  the page, the study's pages, the dialogs and the send.

## Not built, and not verified

- **Monday was never run against a live account from the build machine.** The
  client follows Monday's published schema and documentation as read on
  2026-12-27 and is tested on a stand-in. The first connect on a real board is
  the real test; a column Monday refuses is reported with Monday's own words
  and the rest of the row is still written.
- **The Overpass request was run live on 2027-01-02** at New Jersey lots, on
  the first server of the list. It refused about one request in four (429 or
  504, "retry after 10 seconds"), and the second server answered none from the
  build machine. A refusal is said as not read.
- **The Census boundary-layer fallback** was not run live (the geocoder
  answered every time).
- **Terrain is slow.** USGS's point service answered in 13 to 29 seconds a
  point on the day it was checked, so terrain is often "not read". A faster
  3DEP source is not wired.
- **OpenStreetMap buildings are not a fallback** for FEMA's record.
- **Statutes on file: Illinois only.** Elsewhere the judge says who zones the
  lot and applies the model fire code's clearances; the state's own siting
  law, if any, is a person's to check. Stormwater thresholds are on file for
  three Illinois counties.
- **Gate 2 and the Final Gate are checklists**, not automation: no site
  design is drawn here, no ZPD report is bought, no estimate or pro forma is
  run, nothing is filed with a utility.
- **No two-way sync.** The board is written, never read back into the Site
  Finder, and the pipeline's stage is a person's on both sides.
- **The zoning tracker is a snapshot** (2026-12-27) and thin in several PJM
  states.
- Nothing here is legal advice, a utility's commitment or an authority's
  approval, and the pages say so.
