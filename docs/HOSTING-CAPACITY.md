# Hosting and interconnection capacity (2026-10-17)

Where a utility publishes how much generation or load a feeder can still
take, how to read it, and the prototype that already does for two open
ArcGIS publishers. This is a research note. It does not change a
production map, a Firestore record, or an environment variable.

The machine check is `npm run validate:data -- --live`. It asks PG&E,
National Grid Massachusetts and National Grid New York for one known
point each. No key. A miss is an error. A hit is recorded in the JSON
report and is not treated as a failure.

## What was actually opened

On 2026-10-17 the following answered. Everything else in the catalog
below is a viewer the product already links, or a sibling service that
was listed and not queried.

| Source | What answered | Grain | Units on the wire | Sample |
|---|---|---|---|---|
| PG&E GRIP `DRPComplianceRelProd` FeatureServer layer 3 `LineDetail` | HTTP 200, features | Line section | Kilowatts | San Francisco (37.7749, −122.4194): feeder `022011121` “SF X (MISSION) 1121”, `LoadCapacity_kW` 315, 12 kV. `GenCapacity_kW` was null on that section and stays null |
| National Grid MA `MASDP/Nodal_Hosting_Capacity_MA` MapServer layer 0, “Local Feeder Level Hosting Capacity for PV” | HTTP 200, features | Feeder | Megawatts | Worcester (42.2626, −71.8023): feeder `05_01_11J331`, substation `FARADAYSTREET11`, max 1.8 MW → 1,800 kW, min 0.3 MW → 300 kW, 4.16 kV, `hca_refresh_date` `10/02/2026` |
| National Grid NY `NYSDP/Hosting_Capacity_Data` MapServer layer 0, same layer title | HTTP 200, features, once the field list matches the layer | Feeder | Megawatts | Buffalo area (42.8656, −78.7709): `Master_CDF` `36_01_12161`, bank `121 CLINTON ST TB 1`, max 2 MW → 2,000 kW, min 0.2 MW → 200 kW, 4.8 kV, refresh `2026-03-31` (the service sends epoch milliseconds `1774915200000`) |

`https://services9.arcgis.com/.../DRPComplianceFeatureSVC` returns an
HTTP 200 whose body is `Invalid URL`. The service that answers is
`https://services2.arcgis.com/mJaJSax0KPHoCNB6/arcgis/rest/services/DRPComplianceRelProd/FeatureServer`.
Layer 2 on that server is `FeederDetail` (existing and queued DG, no
ICA kilowatts). Layer 3 is the line-section ICA. Layer 4 is `ICA Not
Available`. The prototype reads layer 3 only.

National Grid’s REST directory
(`https://systemdataportal.nationalgrid.com/arcgis/rest/services?f=json`)
lists folders `Hosted`, `MASDP`, `NY_Sandbox`, `NYSDP`, `RISDP`,
`Utilities`. Under `NYSDP`, also listed and not queried: `ESS_Charge_Data`,
`ESS_Discharge_Data`, `ESS_Phase1`, `EV_Load_Serving_Capacity`. Under
`RISDP`, also listed and not queried: `Hosting_Capacity_All`,
`Hosting_Capacity_no_Voltage_AntiIslanding`, `Hosting_Capacity_without_Voltage`,
`RISDP_HostingCapacity`. `NYSDP/Nodal_Hosting_Capacity_NY` is not a
service; the PV layer is `Hosting_Capacity_Data`.

Asking the New York layer for Massachusetts names (`feeder_cdf`,
`substation_name`) returns HTTP 200 with `Failed to execute query` and
no features. The New York field list is `Master_CDF` and
`substation_bank_name`. A point-plus-distance query works on all three
once the names exist on that layer.

## Architecture

One registry, server-side, one shape.

1. `api/_lib/hosting-capacity.js` is the registry. It builds the query
   URL and normalizes one feature. It does not fetch. The caller passes
   `fetch` (today: `scripts/validate-analysis-data.js --live`).
2. The query runs on the server. Browsers cannot set the Referer ComEd
   requires, and a page should not learn each publisher’s field names.
3. The normalized record is kilowatts, a feeder id, a name, a
   substation, voltage, an as-of date, and a note. A blank capacity
   stays null. It is not stored as zero.
4. A line-section ICA is the minimum of the hourly criteria on that
   section. Sections on one feeder share the feeder limit. They are not
   added. The PG&E note on every row says so. Load, generation, and
   generic PV are separate fields (`LoadCapacity_kW`, `GenCapacity_kW`,
   `GenericPVCapacity_kW`), including the with- and without-OpFlex
   variants on the same layer. The prototype keeps the three headline
   kilowatt fields.
5. ComEd stays on `api/_lib/comed-service.js`. That gateway answers only
   with the viewer’s Referer, and the service name rotates monthly
   (`SEP2026` as of this review). It is not an open endpoint and it is
   not in this registry. The harness treats a name two months behind as
   a warning and three months behind as an error.
6. A point with no feature is “not published here”, not a zero. Single
   phase and networked secondary often have no ICA; PG&E draws those on
   their own layers.
7. `grid-atlas-national.js` still deep-links the human viewer (`url`).
   `api` is set only where this pass confirmed a layer: PG&E, National
   Grid MA, National Grid NY. The report renderer does not call `api`.
8. Do not feed these figures into `api/_lib/grid-verdict.js` until a
   reviewer accepts the unit conversion on a live feeder. The conversion
   is tested. The verdict path still takes the circuit number it is
   given.

A later daily job is the same command. It needs outbound HTTPS and no
secret. `OPENEI_API_KEY` and `EIA_API_KEY` add the tariff and retail-price
spot checks described in `docs/ANALYSIS-AUDIT.md`; they are not required
for hosting capacity.

## Prototype

```js
var H = require('./api/_lib/hosting-capacity');
var url = H.queryUrl('pge-grip', 37.7749, -122.4194); // or 'ng-ma-feeder', 'ng-ny-feeder'
// GET url, then H.normalize(id, feature) for each feature
```

`queryUrl` refuses an unknown id, a bad latitude or longitude, and a
radius outside 1 m–5 km. The default radius is 250 m for PG&E and
1,000 m for National Grid. `metadataUrl` is the layer document.

National Grid megawatts become kilowatts with
`Math.round(n * 1000000) / 1000`, so 1.8 MW is 1,800 kW and 0.01334 MW
is 13.34 kW. The Worcester sample’s queued and installed DG were
0.00456 MW and 0.01334 MW (4.56 kW and 13.34 kW), which is a small
amount of DG, not a megawatt that was dropped.

## Catalog

**Verified, wired.** The three rows in the table above. No login.

**In production already, not in this registry.** ComEd BESS hosting
capacity, feeder grain, `BESS_HC` / `PV_HC_kW` / `EV_HC_kW` / `Feeder_Q`
on layer 75, Referer-gated `usrsvcs` gateway, name rotates monthly.
See `api/_lib/comed-service.js` and `docs/GUIDED-SITE-FLOW.md`.
What each of ComEd's fields means is confirmed from ComEd's own map
configuration, below (*ComEd's fields, confirmed*). In one line: `EV_HC_kW`
is Estimated Net Load Capacity, `PV_HC_kW` is Estimated Net Generation
Capacity, and `BESS_HC` is neither: it is the colour of the map, the
smaller of the two.

**Listed in a directory on 2026-10-17, not queried, not wired.**
National Grid Rhode Island hosting layers under `RISDP`, and National
Grid New York ESS and EV load-serving layers under `NYSDP`. Field names,
units and a sample point are still to be read before an adapter.

**Viewers already linked from Grid Atlas, not probed this pass.** The
`HOSTING` array in `grid-atlas-national.js` deep-links these. An `api`
of null means this pass did not confirm a feature service. Do not paste
a guessed ArcGIS URL into that array: a 404 that looks like “no
capacity” is worse than a link to the utility’s own map.

| Utility | States on the atlas entry | How the public page is reached |
|---|---|---|
| Ameren Illinois | IL | Utility hosting-capacity map |
| Ameren Missouri | MO | Utility hosting-capacity map |
| Con Edison | NY | Utility hosting-capacity page |
| NYSEG / RG&E | NY | Distributed-generation page |
| PSE&G | NJ | Utility solar page |
| Southern California Edison | CA | Distribution resource plan portal |
| SDG&E | CA | Integration capacity analysis map |
| Xcel Energy | CO, MN, NM, TX, WI, MI, ND, SD | Hosting-capacity map (one page for every Xcel state) |
| Duke Energy | NC, SC, IN, OH, KY, FL | Hosting-capacity map |
| Dominion Energy | VA, NC, SC | Hosting-capacity map |
| Georgia Power | GA | Renewable-programs page, not confirmed as a feeder map |
| Consumers Energy | MI | Distributed-generation page |
| DTE Energy | MI | Generation-interconnect page |
| Eversource | CT, MA, NH | System data portal |
| Oncor | TX | Generation-interconnection page |
| CenterPoint Energy | TX, IN, OH, MN | Distributed-generation page |
| APS | AZ | Interconnection page |
| Salt River Project | AZ | Interconnection page |
| Portland General Electric | OR | Generation-interconnection page |
| Puget Sound Energy | WA | Interconnection page |
| Baltimore Gas & Electric | MD | Hosting-capacity map |
| Pepco | MD, DC | Hosting-capacity map |
| PECO | PA | Hosting-capacity map |
| PPL Electric | PA | Generate-your-own-power page |
| MidAmerican Energy | IA, IL, SD, NE | Generation-interconnection page |
| Alliant Energy | IA, WI | Interconnection page |
| We Energies | WI, MI | Interconnection page |
| Evergy | KS, MO | Interconnection page |
| OG&E | OK, AR | Interconnection page |
| Entergy | LA, AR, MS, TX | Interconnection page |
| NV Energy | NV | Generation-interconnection page |
| PacifiCorp | UT, OR, WY, ID, WA, CA | Interconnection page |
| Idaho Power | ID, OR | Generating-your-own-energy page |

Several of those pages are an interconnection form rather than a feeder
map. They stay as links until someone opens the map and records the
service.

Arizona was opened utility by utility on 2026-10-20: no utility there
publishes distribution hosting capacity (APS and SRP above are
interconnection pages, as the table says). The list, the links, the route
each utility offers instead and the City of Mesa's own service-area map are
in `docs/HOSTING-ARIZONA.md`.

**Publishers not in the atlas, and not probed.** Central Hudson and
Orange & Rockland (New York joint-utilities maps), Unitil
(Massachusetts and New Hampshire), United Illuminating (Connecticut),
Hawaiian Electric, and the other New Jersey utilities (JCP&L, Atlantic
City Electric, Rockland Electric). Add one only after its layer, grain
and units are read the way the three above were.

## ComEd's fields, confirmed

Confirmed 2026-12-29 from ComEd's own public configuration, after the Site
Finder called a real site a no-go off the wrong field (480-484 W 16th St,
Chicago Heights: it read 0 kW of battery hosting capacity on a circuit
ComEd publishes 790 kW of net load capacity for). Nothing here is inferred
from a field's name.

**Where it was read.** ComEd's public map is the ArcGIS Experience
`00681790435241dea4bc44922e57151c` ("ComEd HC BESS Web Experience EXB",
"Last Updated: December 2026"). Its web map is item
`919f8bb40bd94641af9261fd7191879b` ("ComEd_BESS_Hosting_Capacity_EXB") on
`exelonutilities.maps.arcgis.com`. The popup definition of that web map
says which field stands behind each label a person reads on the map, and
its renderer says what the colours are. Layer 75 is the feeder layer the
Site Finder reads at an address; layers 71 to 74 are the township to
sixteenth-section blocks and print only the two capacity lines. ComEd's
About panel also links a "Pop-Up Definitions" PDF; it was not downloaded.

| ComEd's label, as its map prints it | Field | What it is |
|---|---|---|
| Feeder | `FDR` | The circuit's id. `F575`. |
| Feeder Alias | `FDR_N` | ComEd's second name for the circuit. `F3563`. |
| Estimated Net Generation Capacity | `PV_HC_kW` (kW) | What the circuit can take from generation: solar, or a battery discharging to the grid. |
| Estimated Net Load Capacity | `EV_HC_kW` (kW) | What the circuit can serve as new load: an EV site, or a battery charging. |
| Feeder DER in Queue | `FDR_Q` (kW) | Generation already waiting to connect on the feeder. |
| Battery Profile exists? | `FDR_BP` | Yes or No. |
| Substation | `SS` | The substation, as ComEd names it. `TDC457`. |
| Substation Alias | `SS_N` | ComEd's second name for the substation. `S0589`. |
| Queue Report Refresh Date | `Queue_RD` | The date of the queue figure. |
| *(no label: not in any popup)* | `BESS_HC` (kW) | **The map's colour.** The class breaks are "0 - 500 kW", "501 kW - 1000 kW", "1001 kW OR MORE". It is the smaller of `PV_HC_kW` and `EV_HC_kW`: both ways. |

Before December 2026 the first, second and fifth fields were `Feeder`,
`Feeder_N` and `Feeder_Q`. `api/_lib/comed-service.js` sends a query out
under the new names and gives a reply the old names back beside the new, so
every reader works on either. Neither `api/comed-proxy.js` nor
`workers/comed-proxy-worker-v10.js` strips or renames a field: both pass
ComEd's reply through, so nothing has to be redeployed for the fields.

**Checked against live records** (2026-12-29, asked by feeder id; the
dataset and its `DEC2026` layer version are unchanged):

| Feeder (alias) | Substation (alias) | Net generation | Net load | `BESS_HC` | In queue | Battery profile |
|---|---|---|---|---|---|---|
| F575 (F3563) | TDC457 (S0589) | 0 kW | 790 kW | 0 | 0 kW | Yes |
| Z13783 (F5715) | TSS137 (S0667) | 356.52 kW | 2,160 kW | 356.52 | 0 kW | |
| H321 (F3863) | TSS132 (S0662) | 0 kW | 2,810 kW | 0 | 34.18 kW | No |

In each, `BESS_HC` is the smaller of the other two, and the figures match
what ComEd's map prints for the circuit. Z13783 is the circuit an earlier
screen recorded as "356.52 kW `BESS_HC`": that is its generation side, and
it has 2,160 kW of net load capacity.

**What was wrong in our tools.**

1. `BESS_HC` was used as the battery's hosting capacity, and the Site
   Finder headed it "Estimated Net Load Capacity". A circuit with no
   generation capacity and 790 kW of load capacity read 0 kW, "No capacity"
   and "Not this one".
2. `SS_N`, the alias, was printed as "Substation". ComEd's substation name
   (`SS`) and its battery profile (`FDR_BP`) were never asked for.

Before and after, the Site Finder's card and panel for that address on the
same record (ComEd's answer for F575, served to the page by the test
harness): `docs/screenshots/comed-net-load/f575-before.png` (the page as it
was on `main`: "No capacity", 0 kW, score 3, "Not this one", "F575 · S0589")
and `f575-after.png` (790 kW of net load capacity, 0 kW of net generation
capacity, battery 790 kW, score 36, the storage verdict, "F575 · alias
F3563", "TDC457 · alias S0589"); `f575-after-record.png` is ComEd's record
under ComEd's own headings, `f575-after-phone.png` the phone app.

**The rules now.**

- **Both figures are shown, under ComEd's own labels**, in ComEd's order,
  with the feeder and its alias, the substation and its alias, the queue
  and the battery profile: the Site Finder's card, panel and phone app,
  the ComEd Capacity Finder's point panel, and the feasibility study.
  `BESS_HC` is labelled as what it is: both ways, the map's colour.
- **A battery is sized on net load capacity** in the Site Finder (Thomas,
  2026-12-29: "Use net load"). The queue is generation waiting to connect
  and is not taken off the load side. Where ComEd publishes no load side
  the figure is `BESS_HC` less the queue, as before; a blank is never read
  as a zero. The same rule holds on every utility the registry reads a load
  side from (`api/_lib/listing-circuit.js` `LOAD_SIZED`, 25 utilities);
  a utility that publishes generation only keeps its figure and says so.
- **The storage verdict** says which battery the two sides describe:
  - load above 0 and generation above 0: an export-capable battery up to
    the smaller of the two, and a non-export or limited-export battery up
    to the load side;
  - load above 0 and generation 0 (or taken by the queue): a non-export or
    limited-export battery behind the meter up to the load side; export
    needs a ComEd study. Amber.
  - nothing on the load side: needs ComEd's pre-application report and
    manual verification. Amber.
- **Never a no-go from hosting capacity alone** (Thomas's rule: hosting
  capacity is verified manually first). A circuit that reads as having
  nothing left is *Under review*, in amber, with what was read, whose
  figure it is, and a **Verify on ComEd map** link to ComEd's own map.
  That holds on the card, the pin, the phone, the ledger's label
  ("0 kW published", "Taken by the queue"), the Feasibility 0 study and the
  battery's three-gate study: a capacity read under the floor is "Under
  review: verify with the utility" (on the tracker board, "Active /
  Screening"), never No-Go. A No-Go still comes from the lot: a parcel
  read whole that fits no enclosure.
- **Saved sites and exports keep both figures and which one was used**:
  `loadCapacityKw`, `generationCapacityKw`, `hostingCapacityKw` and
  `capacityBasis` (`load`, `generation` or `both`) on a starred site;
  `load_capacity_kw`, `generation_capacity_kw`, `both_ways_kw`,
  `published_queue_kw`, `capacity_basis`, `feeder_alias`,
  `substation_name`, `substation_alias` and `battery_profile` in the
  exports. The older `Substation` column still holds ComEd's alias, so a
  sheet joined on it keeps working; the new columns say which is which.

**The national door judges a battery on the load side too** (2026-12-29;
Thomas, asked whether Omega Prime, Grid Check and the portfolio screen
should judge a battery on net load as the Site Finder does: "Yes, use net
load").

- **Who.** `api/hosting-capacity.js` asks `listing-circuit.js loadSized`,
  the one list (`LOAD_SIZED`, the Site Finder's own). A storage question at
  a circuit that carries a load side hands the verdict engine both sides
  whole, as `hosting-sources.js sidesOf` gives them. Its readers are Omega
  Prime's Circuit step, Site Map's Grid Check, Site Plan's layer, Grid
  Atlas's pin and the portfolio screen and assessment.
- **The rule** (`api/_lib/grid-verdict.js`, `grid-verdict-v2`). The room is
  the load side's: the figure as published, a range at its low end, and a
  queue of LOAD where the utility publishes one, by that utility's own rule.
  The DER queue is generation waiting to connect and is never taken off it.
  The states and thresholds are the ones the engine always had (Fits · Fits
  only smaller · Needs a study).
- **The generation side is said after the judgement, never as it**: what is
  published, the queue by its rule, a restriction on new DER, and what is
  left to send back. A fit the generation side does not carry in full is a
  fit with a condition (`verdict.caution`), drawn amber. F575 with a 250 kW
  unit: "Fits", amber, "Circuit F575 has about 790 kW of room on the load
  side, which a battery is sized on: 790 kW published. The 250 kW unit fits
  with 540 kW to spare. The generation side has no room (0 kW published,
  none queued): a battery here does not export, or limits its export, and
  sending power back to the grid needs the utility's study." It read "Needs
  a study" before, on 0 kW.
- **Two circuits at one address.** The circuit judged is still the nearest
  with a published figure; between circuits the same distance away it is the
  one with the most room on the load side, as the Site Finder's ComEd pass
  picks it.
- **The record.** `grid.circuit` keeps `sized: 'load'`, `gen`, `exportKw`,
  `export` (none · limited · full · open · unknown) and `bothKw` (the
  both-ways net, kept) only where the door judged on the load side; a
  generation side whose map did not answer is marked `genUnanswered`, never
  "not published". A project judged before keeps its verdict until its
  circuit is checked again.
- **The portfolio and the feasibility study.** Both ask the door about a
  LOAD and read a battery off the same answer, so the door's answer carries
  `battery` (how a battery is sized at the circuit answered) **by what that
  question read**. A question reads only the layers marked for it
  (`hosting-sources.js batteryReads`, `listing-circuit.js questionReads`):
  - ComEd, PECO, PG&E, SCE, SDG&E, LADWP and Eversource's navigator answer
    every question from the same service, so a load question reads both
    sides and the block is whole.
  - Ameren Illinois, PSE&G, JCP&L, Atlantic City Electric, Pepco, Delmarva,
    BGE, FirstEnergy Ohio, AEP Ohio, Duke Energy Ohio, AES Ohio, Indiana
    Michigan Power, DTE and Eversource's legacy maps publish the generation
    side on layers of its own, which a load question does not read. The
    block has the load side and `genNotAsked`; the card says "the
    generation side is not read at the screen, so what it can send back is
    the utility's map to say". Never "not published" (it is published) and
    never "did not answer" (it was not asked).
  - Rockland and United Illuminating answer a load question from EV
    headroom and an EV map, which are not the charging side their battery
    maps publish. No block: that figure is never called a battery's load
    side, and those sites read as they did.
  The screen keeps the block; the assessment's flag reads "A battery here is
  sized on the load side. The circuit's generation side has no room (F575),
  below the 600 kW sized here: a battery that size does not export, or
  limits its export, unless the utility's study allows more." A site
  screened before has both sides and no block: the load side is the size
  and the generation side as published is what may be sent back, until it
  is screened again, and only at a utility whose load answer is the
  battery's (the record's own utility key; a record that names none is not
  guessed at). Only assessments the reading changes are run again. Open
  Omega Prime, Grid Check or Grid Atlas at the site for the generation side
  where the screen does not read it: they ask a battery question.
- **What it is not.** A load or an export question, a circuit with no load
  side and a utility that publishes none are judged as before. FirstEnergy
  Ohio publishes its load side on a map of its own, which the door's battery
  answer does not read: there Omega Prime, Grid Check and Grid Atlas still
  judge on FirstEnergy's own battery figure, while the Site Finder, the
  portfolio screen and the feasibility study read the load map. The
  portfolio screen asks one question, about a load, so it does not read the
  generation side at every utility (above); a second, battery question from
  the screen would, and was not added.
  "Needs a study" keeps its colour; under this rule it means the load side
  is short. On a circuit its utility restricts for new DER (Atlantic City
  Electric, Pepco, Delmarva) the restriction used to cap the battery's
  figure; it is now the condition on export, with "ask it whether it also
  holds a battery that does not export". That is a judgement call and
  Thomas's to overrule.
- **The names.** What the door's readers PRINT changed by one rule
  (`omega-grid-verdict.js names`): Omega Prime's Circuit step, Site Map's
  Grid Check, Site Plan's layer and the proposal a customer is sent read
  "F575 (alias F3563)" and "substation TDC457 (alias S0589)", with "Battery
  profile exists?" beside them. They printed ComEd's Substation Alias as the
  substation, and its Feeder Alias under our own word for it ("queue report
  F3563"). A project whose circuit was read before the names were carried
  says "substation alias S0711" with no re-read; every other utility prints
  as it did.

**What is not changed.**

- **The ComEd Capacity Finder's scans, reports and CSVs**
  (`comed-capacity.html`). Its point panel and deal header now read as
  above; a scan still ranks on the field its *Battery* option names
  (`BESS_HC`), and its "Substation" column is still the alias.
- **The Verify link opens ComEd's map, not the site on it.** ComEd's
  current app takes no centre in its address; the person searches the
  address there.
- **The ComEd dataset URL and the `DEC2026` layer version.**

Tests: `tests/comed-service.test.js` (every field the popup prints is
asked for), `tests/circuit-attribution.test.js` and
`scripts/tests/tcomedsides.js` (the one sizing rule in the Site Finder's
three readers and the national door, record by record),
`scripts/tests/tsitefinderside.js` (the card, the stop and the storage
verdict, with a sweep that no row says "No capacity"),
`scripts/tests/thostingsources.js` (the door's sentence, the two circuits
at one address, a generation map that did not answer, and what a load
question reads of a battery at each kind of utility),
`scripts/tests/tgridverdict.js` (the engine's load-side rule and Grid
Check's rows), `tgridlayer.js`, `tgridatlashosting.js`, `tgridscreen.js`
and `tassess.js` (each reader of the door), `scripts/render-grid-panel.js`
and `scripts/render-omega-prime.js` (H321 in Chromium: Fits, in amber) and
`scripts/test-customer-quote.js` (the names rule, with F575 on a proposal),
`scripts/tests/tfeasibility.js` and `tbessqualification.js` (never a
no-go from capacity; the study's generation side from the door's own
block, and "not read" where its question does not read it), and the F575 walk in
`scripts/test-sitefinder-ui.js` and `scripts/test-sitefinder-app.js`.
ComEd's terms call the map "for guidance purposes only and its accuracy is
not guaranteed", which is why a published figure is verified with ComEd
before a site is ruled in or out.

## What the state programmes ask for

These are the public programmes the maps come from. Cadence below is
what the services stamped on 2026-10-17, not a claim that every utility
in the state refreshes on that schedule.

- **California.** The CPUC distribution-resources-plan proceeding
  requires the three large utilities to publish integration capacity
  analysis. PG&E’s open FeatureServer is wired. SCE and SDG&E publish
  ICA maps; their services were not opened. PG&E’s line section carries
  `ICA_Analysis_Date` and `Last_Update_On_Map`. The San Francisco
  sample’s map date was August 2026.
- **New York.** The joint utilities publish hosting-capacity maps under
  the Public Service Commission’s hosting-capacity orders. National
  Grid upstate is wired. Con Edison and NYSEG/RG&E are linked only.
  National Grid’s New York refresh on the sample feeder was 31 March
  2026, so a feeder can sit for months between stamps. `feeder_dg_connected_since_refresh`
  is on the layer and is not yet copied into the normalized record.
- **Massachusetts.** The distribution companies publish hosting capacity
  through the Department of Public Utilities’ interconnection work.
  National Grid is wired (refresh 2 October 2026 on the Worcester
  feeder). Eversource is linked. Unitil is not in the atlas.
- **Illinois.** ComEd and Ameren Illinois both publish maps. ComEd is
  already queried through the Referer proxy, at the feeder, with the
  queue (`Feeder_Q`) available to net. Ameren is a link.
- **Minnesota.** Xcel publishes a hosting-capacity map. The atlas links
  Xcel’s page for Minnesota and the other Xcel states. The download or
  the layer behind that viewer was not opened, and some Xcel views ask
  for a login. Treat it as login-unknown until it is opened.

Update cadence for a new utility is whatever the layer stamps
(`hca_refresh_date`, `ICA_Analysis_Date`, `Last_Update_On_Map`), read
on a sample, not a guess of “monthly”.

## Adding the next utility

1. Open the service directory or the viewer’s network log and copy the
   layer URL that returns features.
2. Read `?f=json` and keep only field names that layer has.
3. Add one object to `SOURCES` with `shape` `pge-line` or `ng-pv-feeder`,
   or a new shape and a branch in `normalize`, and set `units` to what
   the service publishes.
4. Pin a fixture in `scripts/tests/tanalysisvalidate.js`, including a
   blank capacity staying null and a megawatt value landing on the
   kilowatt it should.
5. Add one known point to the `--live` list in
   `scripts/validate-analysis-data.js`.
6. Set `api` on the matching `HOSTING` row. Leave `url` as the page a
   person can open.
