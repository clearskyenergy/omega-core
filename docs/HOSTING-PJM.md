# Hosting capacity in the PJM states (checked 2026-12-09)

Three passes on the same day. The first (below) covers Delaware, DC, Maryland
and Pennsylvania; the second
([Second pass](#second-pass-2026-12-09-new-jerseys-pseg-phis-restrictions-and-eight-more-states))
re-wires PSE&G, moves PHI's restrictions, and adds Ohio, Virginia, West
Virginia, Indiana, Kentucky, Michigan, North Carolina and Tennessee, with a
dated table of every utility checked. The third
([Third pass](#third-pass-2026-12-09-the-four-published-maps-that-are-not-wired))
goes back to the four published maps that are not wired (Dominion, PECO,
BGE, SMECO), reads each one's terms, and looks again for a new map from the
utilities that publish none. Where the third pass corrects something said
further up, the earlier text says so and points down.

The national door's PJM answers (`POST /api/hosting-capacity`), first pass:
which utility serves a point in these four states and what each publishes.
Primary sources only: PHI's, BGE's and PECO's own ArcGIS services (metadata,
then one point read at each test location), each utility's own pages, and the
national territory layer's own attributes. Every layer, field and figure below
was read on 2026-12-09. Ohio, Virginia, West Virginia and five more states
are the second pass (below).

`api/_lib/hosting-sources.js` carries the entries under `PJM_VERIFIED_AT`
(`2026-12-09`); `scripts/tests/thostingsources.js` holds them.

## The answer

| Utility | EIA id | States | Status | What is read |
|---|---|---|---|---|
| Pepco | 15270 | DC, MD | **verified** | PHI layers 0–1: generation kW, line section; PHI EV load MW |
| Delmarva Power | 5027 | DE, MD | **verified** | PHI layers 2–3: generation kW, line section; PHI DER restriction (required); PHI EV load MW |
| BGE | 1167 | MD | **verified** (wired 2026-12-10 on the owner's decision: fifth pass) | the grid block's generation range, kW; its EV load range, MW; its restricted feeders |
| PECO | 14940 | PA | **verified** (wired 2026-12-10 on the owner's decision: fifth pass) | a load map: one MVA figure per quad |
| Potomac Edison | 15263 | MD | **verified** | FirstEnergy's Maryland feeder grid: generation MW, queue, limiting factor |
| Delaware Electric Cooperative | 5070 | DE | none | a feeder tier map (no new connections / non-export / available), no figure |
| SMECO | 17637 | MD | **verified** (switched on 2026-12-09, on the background allowlist) | solar hosting capacity by line section, a MW figure, its October 2024 map (third pass) |
| Choptank Electric | 3503 | MD | candidate | substations closed to solar or Level 1 only (November 2026), no figure |
| PPL Electric | 14715 | PA | none | says it publishes no hosting capacity maps |
| Duquesne Light | 5487 | PA | none | application levels and fees only |
| Met-Ed, Penelec, Penn Power, West Penn | 12390, 14711, 14716, 20387 | PA | none | FirstEnergy publishes maps for NJ, MD and OH only |
| UGI, Citizens', Wellsborough | 19390, 3597, 20334 | PA | none | interconnection or contact page only |
| Delaware, Maryland, Pennsylvania municipals; MD and PA co-ops | (listed in the registry) | | none (groups) | contact the city, borough or co-op |

Pages for every row are in the registry entry (`viewerUrl`); each was opened
on 2026-12-09. Exelon's pages block scripted reads and were opened in a
browser.

## Pepco and Delmarva: the same company's data as Atlantic City Electric

PHI (Pepco Holdings, under Exelon) publishes one service for its three
utilities in ArcGIS org `agWTKEK7X5K1Bx7o`:

- **`PHI_Hosting_Capacity10_2_2026`**, the current dated publication: `0 PEPCO`,
  `1 PEPCO_PrimaryLatera1_2phase`, `2 DPL`, `3 DPL_PrimaryLatera1_2phase`,
  `4 ACE`, `5 ACE_PrimaryLatera1_2phase`, `6 PHI_ServiceTerritory`. Every
  layer carries the same fields, the ones the ACE entry already reads
  (`FeederID`, `Substation`, `Voltage`, `Allowable_PV_kW`,
  `Transformer_Large_Gen_HC`, `Total_Pending_Gen_kW`, `Last_Updated`).
  `Last_Updated` on the features read is 2026-09-30.
- **`PHI_Hosting_Capacity_Public`**, the June 2026 publication, same layers
  and fields: the stale stand-in, as for ACE.
- PHI's own web map `5a5650aece5f462f9266ac792e4380fb` ("PHI Hosting
  Capacity") names the dated service, so `resolve` finds a renamed
  publication for all three utilities from the one map.

Read the same way as ACE (`readAceGen`): `Allowable_PV_kW` does not apply the
substation transformer limit, so the smaller of it and
`Transformer_Large_Gen_HC` is the figure, and pending generation is
subtracted (`queue: 'subtract'`).

**Test reads, 2026-12-09:**

- Pepco, Rockville MD (39.084, −77.153): feeder 14860, Rockville
  substation, 13.8 kV, `Allowable_PV_kW` 12,850.9, transformer 57,637.5,
  pending 27.3 kW. EV load on 14859 nearby: 3.13 MW.
- Delmarva, Wilmington DE (39.7459, −75.5466): feeder DE0100, Christiana,
  12 kV, `Allowable_PV_kW` 6,655.9, transformer 26,523.8, pending 0.

**Restrictions.** `PHI_Restrictions_Public` (`0 DER Restrictions`,
`1 1& 2 Phase Lateral`; `FEEDERID`, `Restriction_kW`,
`Restriction_Category`) holds 91 Atlantic and 49 DPL rows and **no Pepco
row**. Delmarva joins it as a required layer, as ACE does: a feeder
restricted to 0 kW (category A rows exist, for example DE0222 Brookside) reads
0, and a reading without the restriction service is never judged. Pepco has
no restriction join, and its note says so: a restricted Pepco feeder would
not show here.

A newer dated restriction service, `PHI_Restrictions_10_23_26`, holds 106
Atlantic and 57 Delmarva rows (region spelled `Delmarva`). The second pass
found it on PHI's own restrictions web map and moved ACE and Delmarva to it
(below); `PHI_Restrictions_Public` stays with the June stand-in.

**EV load.** `PHI_EV_Load_Serving_Capacity` (`0 Mainline & 3 Phase Lateral`,
`1 1 & 2 Phase Lateral`; `Capacity_MW`) covers Atlantic (343), DPL (467) and
Pepco (1,393), so both utilities read it for load.

**Downtown Washington** is an underground secondary network. PHI maps it
separately (`DC_UG_Secondary_Network`: `0 DC_Sec_SVC_Network`,
`1 DC_Sec_Network`) with no hosting figure; a site there is studied by Pepco.

## BGE: published, not wired (until 2026-12-10: see the fifth pass)

BGE's services sit in the same PHI org:

- `BGE_HOSTING_CAPACITY_AGOL`, layers 37, 38, 39, 41 and 42, each "Estimated
  Hosting Capacity (kW)", last edited 2026-10-15. Each is a **grid of
  blocks**, from about 100 m (42) to about 1.6 km (39) a side, and each block
  carries the `Count_`, `Sum_`, `Min_` and `Max_` of
  `Hosting_Capacity_Remaining_kW` and `DER_Installed_and_approved_kW` over
  the line segments inside it. No feeder, substation or voltage is published.
  A block was read at Baltimore (39.2904, −76.6122) on 2026-12-09 and
  answered with its lowest and highest segment; at every grain the highest
  tops out at the same round figure, which reads as a cap. (The block's
  figures were printed here until the third pass: BGE's terms forbid
  reproducing the map's information, so this public file no longer carries
  them.)
- `BGE_HOSTING_CAPACITY_EPRI_AGOL` (mile, quarter and sixteenth grids of
  `FEEDER_AVAIL_CAP_MW_MIN` / `SUBSTATION_AVAIL_CAP_MW_MIN`), last edited
  2024-08: older.
- `BGE_EV_Load_Capacity` (feeder and substation MW by grid block),
  last edited 2025-03.
- `BGE_Restricted_Feeders` (`Feeder`, `Nominal_Voltage`, `Substation`,
  `Rating` kW), last edited 2026-09.

It is a `candidate`: a block's min and max cover every segment in it,
neighbouring feeders included, and BGE does not say which figure applies to
an address. Wiring it needs a reader that reports a range for the block
(the worst and best segment) and joins the restricted feeders by name
without a feeder at the point. That is a separate build, and is not claimed
here.

## PECO: published, not wired (until 2026-12-10: see the fifth pass)

- `PECO_Available_Distribution_Capacity_Map`: `0 Major_Quad…` (about
  2 × 1 km cells, shown below 1:35,000) and `1 Minor_Quad…` (about
  200 × 130 m), each with `NET_AVAILABLE_CAPACITY`. Last edited 2025-04-29.
  Philadelphia City Hall (39.9526, −75.1652) answered with one figure for
  its major quad and one for its minor quad. The service names no unit and
  does not say whether the figure is load or generation. (The two figures
  were printed here until the third pass: PECO's terms forbid reproducing
  the map's information, so this public file no longer carries them.)
- `PECO_DER_Interconnect_Viability_Hosted` (layer 3, points: `CIRCUIT1`,
  `SYSTEM_VOL`, `VIABILITY`, `SCORE`, `SCORE_NORM`), last edited 2024-06:
  a score, not capacity.

It is a `candidate` until PECO's own page states the unit and what the figure
measures. A load-only figure would be said as one, as the door already does
for other utilities.

PECO's own page settles it: the map is linked as **"Load Capacity Map"** from
[Large Customer Services](https://www.peco.com/doing-business-with-us/large-customer-services),
the field is labelled "Available Capacity (MVA)" in bands from under 0.5 to
over 5 MVA, and the page calls it available load capacity. It is a load
map with no feeder and no as-of date, so it stays a `candidate` that says so;
PECO publishes no generation or storage figure. The DER viability map is at
[peco.com](https://www.peco.com/smart-energy/my-green-power-connection/developers-contractors/der-interconnection-viability).

## Potomac Edison, Maryland: verified

FirstEnergy publishes Maryland on its own org (`services9.arcgis.com/QhIvHlqYDjdoPWZG`,
the `FIRSTENERGY` constant JCP&L already uses):
**`Hosting_Capacity_MD_WFL1`**, layer 1 "Hosting Capacity - MD" (a feeder
grid, polygons) and layer 0 "Substations". Its web map (`a7c8fa8062364cbd990091b29d14842a`)
labels the fields: `LF_HOSTING_CAPACIT` "Available Capacity (Dist.)(MW)",
`RATED_CAP_GEN` "In Queue Generation (Dist.)(MW)", `IN_SERVICE_GEN` "Total
In Service Generation (Dist.)(MW)", `LF_HOST_CAP_CAUSE` "Limiting Factor
(Dist.)", `FEEDER` "Feeder (Dist.)" (written `SUBSTATION # FEEDER`),
`INSERT_DATE` "Feeder Last Update". The load and battery fields are empty
and FirstEnergy does not show them: generation only.

Frederick (39.4143, −77.4105), 2026-12-09: FREDERICK A # CARROLL STREET,
12.47 kV, 2.28 MW available, 0.03 MW in queue, limited by ground-fault
overvoltage (3V0), last updated 2026-11-23. FirstEnergy does not say whether
the figure is net of its queue, so the queue is subtracted (`queue:
'subtract'`), as for ACE. The page is
[FirstEnergy's Maryland hosting capacity map](https://www.firstenergycorp.com/feconnect/maryland/MD-hosting-capacity-map.html).
Its West Virginia side is the same company and EIA id. All of it (the
eastern panhandle) sits inside Maryland's padded box, so this entry answers
there: FirstEnergy's West Virginia page links no map, the point finds no
cell, and the note says so. West Virginia's own row is the `none` entry
`potomac-edison-wv`. Hagerstown and Thurmont, inside its territory, are
municipal utilities.

## Pennsylvania

No Pennsylvania utility publishes a generation hosting capacity map, and the
DOE atlas lists none. PPL says so in its own
[FAQ](https://www.pplelectric.com/utility/about-us/electric-rates-and-rules/customer-owned-generation/frequently-asked-questions).
FirstEnergy's org holds nothing for Pennsylvania (its maps are New Jersey,
Maryland and Ohio). PECO's is a load map (above).

## The live check

`npm run check:hosting` on 2026-12-09: every source answered at its test
point, including `pepco` (14859, gen 10,559 kW, load 3,130 kW), `delmarva`
(DE0722, gen 6,355 kW, load 5,030 kW), both fallbacks, and `potomac-edison`
(Carroll Street, 2,280 kW, 2026-11-23).

## Territory

The national EIA layer (`Electricity_Rates_H3_Res5`, layer 7) names every
utility above by the ids in the table. Two quirks: Met-Ed (12390), Penelec
(14711) and Penn Power (14716) carry `STATE = 'OH'` on that layer, and
Potomac Edison (15263) and Mon Power (12796) carry `PA`. The registry
matches them by EIA id, so the row's state does not matter for them; a
group (co-ops, municipals) still answers only for a utility of its own
state. No state service-territory layer was added to
`utility-territory.js` in this pass.

## State boxes

`STATE_BOX` gains DE, DC, MD and PA. They overlap one another and New
Jersey's padded box: Wilmington and Felton, Delaware sit inside NJ's
padding, and DC sits wholly inside Maryland's box. A point gets every state
whose box it is in; the EIA id decides the utility. The Felton test now
expects `['NJ', 'DE', 'MD']`, and Delaware Electric Cooperative is named by
its own entry there.

## Second pass (2026-12-09): New Jersey's PSE&G, PHI's restrictions, and eight more states

Ohio, Virginia, West Virginia, Indiana, Kentucky, Michigan, North Carolina and
Tennessee are in `STATES` and `PJM_STATES` since
`hosting-sources-2026-12-09.2`. Every row below was read on 2026-12-09 from
the utility's own map (its ArcGIS app, that app's web map, then the layer's
`?f=json` and one or two point reads) or its own page. "Verified" means a
point read returned a feature with a kW or MW figure that day;
`node scripts/check-hosting-sources.js` answered for every verified row.

### The table

| Utility | State | Status | What it publishes | Proof read, 2026-12-09 |
|---|---|---|---|---|
| PSE&G (15477) | NJ | **verified** (re-wired) | Generation and load at service points, kW, queue already netted | New Brunswick (40.4862, −74.4518): 13 kV, 4,572.5 kW generation, 54 kW pending, station 11,439 kW; load 1,270 kW. Trenton: 97.18 kW with 4,025 kW pending |
| Atlantic City Electric, Delmarva (963, 5027) | NJ, DE, MD | **verified** (restrictions moved) | PHI's October restrictions service | NJ0041, Swainton, restricted to 0 kW, category A, effective 2025-12-17 |
| Ohio Edison (13998) | OH | **verified** | Generation, load and battery, MW, hexagon grid, queue beside it | Akron (41.0814, −81.5190): generation HIGH # MILL 4.16 kV 0.28 MW; load CARROLL # BEACON JOURNAL 2.78 MW; battery AETNA # COLLEGE 0.16 MW |
| The Illuminating Company (3755) | OH | **verified** | the same service | Parma (41.4048, −81.7229): MA # H009MA, 4.8 kV, 0.53 MW, 0.01 MW in queue |
| Toledo Edison (18997) | OH | **verified** | the same service | Toledo (41.6639, −83.5552): DETROIT AVENUE # 1257DT, 13.01 kV, 1.66 MW, 0.01 MW in queue |
| AEP Ohio (14006) | OH | **verified** | Generation and load, kW, hexagon grid, the circuit's queue | Gahanna (40.0192, −82.8793): Bexley 0001009, 13.2 kV, generation 1,929.6 kW, load 1,985.8 kW, 5.22 kW queued |
| Duke Energy Ohio (3542) | OH | **verified** | Generation and load, MW, cells of an eighth of a square mile, lowest and highest per cell | Blue Ash (39.2280, −84.3880): Deer Park 2644 and 2647, generation 5.4 to 6 MW, load 0.9 to 2.7 MW, bank 22.4 MW |
| AES Ohio (4922) | OH | **verified** | Generation and load, MW, hexagon grid | Dayton (39.7589, −84.1916): Eaker AD1204, 12.47 kV, generation 9.0066 MW, load 3.5894 MW (thermal) |
| Dominion Energy (19876) | VA, NC | candidate | Solar capacity as bands on its lines; an EV-only load map | Glen Allen (37.6660, −77.5064) answered with the bands of two lines at 19.92 kV (the bands were printed here until the third pass: Dominion's disclaimer prohibits publishing the tool's results). Not wired (below, and the third pass) |
| Appalachian Power (733) | VA, WV | none | nothing: AEP maps Ohio and Michigan only | `…/company/about/hosting-capacity` does not exist on appalachianpower.com |
| Kentucky Utilities / Old Dominion Power (10171) | KY, VA | none | a transmission bus map only | see LG&E and KU |
| Mon Power (12796) | WV | none | nothing: FirstEnergy's West Virginia page links no map | firstenergycorp.com/feconnect/westvirginia.html |
| Potomac Edison (15263) | WV | none (`potomac-edison-wv`) | Maryland's feeder grid only | FirstEnergy's West Virginia page links no map; a West Virginia point is answered by the Maryland entry's EIA id and finds no cell |
| Wheeling Power (20521) | WV | none | nothing found; its own site did not resolve | AEP's grid holds no West Virginia cell |
| Indiana Michigan Power (9324) | IN, MI | **verified** in MI; unmapped in IN | AEP's grid, kW, Michigan only ("Only Michigan is mapped at this time") | Benton Harbor (42.1167, −86.4542): Main Street 4091421, 12.47 kV, generation 6,763.2 kW, load 5,843.6 kW. Fort Wayne: no cell |
| AES Indiana (9273) | IN | none | applications and its interconnection standard | aesindiana.com/interconnections |
| Duke Energy Indiana (15470) | IN | none | nothing: Duke maps Ohio and the Carolinas | Plainfield: no cell; no Indiana service on Duke's map account |
| NIPSCO (13756) | IN | none | its interconnection process | nipsco.com/services/renewable-energy-programs |
| CenterPoint Energy Indiana (17633) | IN | none | nothing found | its own page was not reached: undetermined beyond the DOE atlas and ArcGIS Online |
| Consumers Energy (4254) | MI | **verified** | Generation only, a lower and an upper value per hexagon | Grand Rapids (42.9634, −85.6681): feeder 152309, 1523_TRF_2, 12.47 kV, 0.47 to 2.9 MW |
| DTE Electric (5109) | MI | **verified** | Generation under 1 MW and EV load, kW, areas around overhead three-phase sections | Livonia (42.3684, −83.3527): circuit 1739836, 13.2 kV, hosting 1,000 kW (the top of the map), EV hosting 0 kW "Constrained" |
| LG&E (11249), KU (10171) | KY | none | a load hosting heat map of TRANSMISSION buses, nothing for distribution | experience `4a449d40e54c43168d8e7880b6ed52f9`: "Highest Additional Load (MW)" by bus |
| Duke Energy Kentucky (19446) | KY | none | nothing | Florence: no cell in Duke's Ohio grid |
| Kentucky Power (22053) | KY | none | nothing | `…/company/about/hosting-capacity` does not exist on kentuckypower.com |
| Duke Energy Carolinas (5416) | NC | **verified** | Generation only, kW, lowest and highest per cell, queue beside it | Matthews (35.1168, −80.7237): Matthews Ret 2409/2412 and Morning Star Tie 2401, 25 kV class, 3,600 to 9,900 kW, 1,182 kW in queue |
| Duke Energy Progress (3046) | NC | **verified** | the same service | Cary (35.7915, −78.7811): Chapel Hill Road and Walker Street 23 kV, 3,600 to 9,900 kW, 1,961 kW in queue |
| TVA's local power companies | TN | none (group) | nothing found | DOE atlas and ArcGIS Online; TVA's own page refused the check (403), so it was not read |
| Kingsport Power (10331) | TN | none | nothing | AEP's grid holds no Tennessee cell; its own site did not resolve |
| BGE, PECO, SMECO, Choptank | MD, PA | candidate (unchanged) | as in the first pass | BGE's terms are corrected (below) |
| PPL, Duquesne, UGI, Met-Ed, Penelec, Penn Power, West Penn | PA | none (unchanged) | nothing | FirstEnergy's site lists a hosting capacity map under New Jersey, Maryland and Ohio only |
| Co-ops and municipals of OH, VA, WV, IN, KY, MI, NC | | none (groups) | not checked one by one | the DOE atlas lists none |

### PSE&G: republished on 2026-11-30

`NM_HCM_ServicePoints/FeatureServer` now answers `499 Token Required`, so
the generation side was unanswered at every PSE&G point. PSE&G's portal
(experience `c28232df7cad40dfb9cf049c9cb97237`, change log 11/30/2026) reads
two new services in the same org (`yHb9HdkiNl1PZaOr`):

- **`NM_HCM_GenerationCapacity`**, layers 0 (primary service points) and 1
  (secondary): `VVT_VOLTAGE`, `circuittype`, `circuitavailability`,
  `stationavailability`, `TotalAvailabilitySymbol`, `PendingSolar`,
  `CompleteSolar`, `Data_AsOf`. PSE&G's glossary: "Available Generation
  Capacity: The remaining generation hosting capacity available for
  additional DER exports after accounting for Complete Generation and Pending
  Generation", so the queue stays `netted`.
- **`NM_HCM_LOAD_EVCapacity`**, layers 0 and 1: `voltage`,
  `capacity_remaining`, `Data_AsOf`, now in **kW** (the old `EVCapacity` was
  MW).

Neither names a circuit or a station any more, so the reading is the nearest
service point's (`id` empty, as JCP&L's transformer points). "Uniform Load"
(a circuit's average load) is not a capacity and is not asked for. The test
point moved from Newark (every service point near City Hall carries nulls) to
New Brunswick.

### PHI restrictions

PHI's own restrictions web map (`cb296fd71b68423e9bcba6d12aae2058`, edited
2026-10-23) reads `PHI_Restrictions_10_23_26` (163 rows a layer: Atlantic 106,
Delmarva 57; the June service has 140). ACE and Delmarva now join it;
`PHI_Restrictions_Public` stays with the June publication, the stale
stand-in. It has no `resolve` rule: the door keeps one resolved address per
entry and that is the hosting service's, so the next rename is the scout's.

### Ohio

- **FirstEnergy** (`Hosting_Polygon_Map_WFL1`, layers 3 battery, 4
  generation, 5 load; MW). Each map names its own feeder for a cell, so a
  storage question is answered from the battery map, export from the
  generation map and load from the load map. FirstEnergy: the figure is "the
  maximum hosting capacity at any node on the displayed circuit", and queued
  applications "may take up capacity and not be reflected on this map", so
  the generation queue is subtracted. One service serves Ohio Edison, The
  Illuminating Company and Toledo Edison; the territory says which.
- **AEP Ohio** (`PROD_MI_HC_GRID`, layer 1 generation, layer 0 load; kW),
  filtered by `STATE_ABBR = 'OH'` as AEP's own map is. AEP evaluates DER from
  150 kW to 7,500 kW, so 7,500 kW is read as "7,500 kW or more".
- **Duke Energy Ohio** (`Ohio_Generation_Map_November_2026`,
  `Ohio_Load_Map_November_2026`; MW). A cell lists every circuit crossing it
  with the lowest, median and highest figure; the lowest and highest are read
  as a range and judged at the low end. The services are renamed each
  quarter; the generation one is found again through Duke's web map
  (`df06d31c5bf949e78ac515a4ba80ede3`), the load one is the scout's.
- **AES Ohio** (`AesOhioCapacityDataView`, layer 0 generation, layer 1 load;
  `ic_max` "Hosting Capacity (MW)"). Its queue fields are named in MW and
  printed in kW by AES's dashboard, so no queue is read.

### Michigan

- **Consumers Energy** (`Hosting_Capacity_Available_Res_9`): a lower and an
  upper generation value per hexagon (MW; Consumers prints kW). The cell's
  `data` column is Consumers' own per-feeder table as JSON text; with one
  feeder in the cell its id, substation and voltage are named.
- **DTE Electric** (`HCA_June_2023`, edited 2026-10-07, and
  `EV_Hosting_Capacity`; kW). DTE maps "only interconnections less than
  1 MW", so 1,000 kW is read as "1,000 kW or more".
- **I&M**: AEP's grid, `STATE_ABBR = 'MI'`.

### Dominion: found, not wired (until 2026-12-10: see the fifth pass)

Dominion's tool is a public REST service
(`services.arcgis.com/DmE6Z8jKWf8lv84J`), but generation is published as
**bands** ("Up to 1, 4, 8, 16, 20 or 24 MW") on 48 state-wide multipart line
features: a point read returns megabytes, names no feeder and gives no
figure, and a band is never read as one. (Corrected on the third pass: the
same read WITHOUT geometry answers in about 2 KB, so the band at a point can
be asked for; what bars it is Dominion's legal disclaimer.) Its EV capacity map has MW by line,
but Dominion says it "should not be used to evaluate, site, or submit
requests for other types of loads", so it is not read as a site's load
capacity. It stays a `candidate` with its tool linked.

### New reader shapes

All small, all in `hosting-sources.js`: `cellRange` (a cell's lowest and
highest figure as a band), `aepDate` (AEP's `MM-DD-YYYY-HH:MM`), a JSON parse
of Consumers' `data` column for the feeder's name only, and `coopsOf` /
`munisOf` for a state's group entries.

### Could not be determined

- TVA's renewables page answered 403 to this check: not read.
- CenterPoint Energy Indiana's, LG&E and KU's, Wheeling Power's and Kingsport
  Power's own interconnection pages were not reached (`viewerUrl` is null or
  the transmission map).
- The co-ops and municipal systems of the eight states were not checked one
  by one.
- Whether Duke's website Terms of Use, which forbid robots on duke-energy.com,
  reach its ArcGIS map is a legal question; every new entry is `terms:
  'review'`.

### State boxes

`STATE_BOX` gains the eight states. Virginia's rectangle holds DC and most of
Maryland and Delaware, and Michigan's (which has to reach the Upper
Peninsula) holds Chicago: Felton now expects `['NJ', 'DE', 'MD', 'VA']` and
Chicago `['IL', 'MI']`. The EIA id still decides the utility and a group
answers only for a utility of its own state; both are tested.

## Third pass (2026-12-09): the four published maps that are not wired

*SMECO was switched on the same day. BGE, PECO and Dominion were wired on 2026-12-10 on the owner's decision; the fifth pass says how and what is still owed. What follows is the record as it stood.*

The owner's ask that day: every PJM listing's energy card should carry its
utility's published capacity. Four utilities publish a map that the door does
not read. Each was read again, live, and each one's terms were read where
the map itself shows them. The registry is `hosting-sources-2026-12-09.3`.
**No wired reading changed, and none of the four was switched on by the
pass itself**: three are barred by their own terms, and the fourth (SMECO) was
proven and waited on one decision that is the owner's. That decision was made
the same day ("Yes, switch SMECO on"): SMECO is `verified` and on the Site
Finder's background allowlist, registry `hosting-sources-2026-12-09.4`
([below](#smeco-switched-on-2026-12-09)).

### The answer

| Utility | Can one point be asked? | What the figure is | Decision | Why |
|---|---|---|---|---|
| SMECO (17637), MD | Yes: about 3 KB at 60 m | A **figure** per line section, MW, with substation and feeder. **Generation (solar) only**. Its October 2024 map, system as of June 2024. No queue, no load side | **Proven, reader and layer in place, switched off** (`candidate`) | Its disclaimer does not bar reuse (it carries a waiver and an indemnity: `terms: 'review'`). Switching it on without putting it on the Site Finder's background allowlist would take Maryland out of the background pass (below) |
| Dominion (19876), VA and NC | Yes, attributes only: about 2 KB | A **band** per three-phase line: "Up to 1, 4, 8, 16, 20 or 24 MW", so 0 to N MW. **Generation (solar) only**. No feeder, no queue | **Not wired** (`candidate`) | Its legal disclaimer: authorized users only; disclosing, copying, publishing or distributing the tool's results is prohibited |
| PECO (14940), PA | Yes, attributes only: about 2.5 KB | A **figure** per quad of its grid, MVA, drawn in bands (under 0.5 to over 5 MVA). **Load only**, 34 kV and below. No feeder, no as-of date | **Not wired** (`candidate`; `terms` corrected from `public` to `review`) | Its terms: not to be reproduced, used in another medium or distributed, and for no purpose but identifying sites for load |
| BGE (1167), MD | Yes (first pass) | The **lowest and highest** remaining PV hosting capacity, kW, of the line segments in a grid block. **Generation** (its EV load map is separate and older). No feeder | **Not wired** (`candidate`) | Its Terms of Use: the same clause, for identifying sites for DER |

Each of the three terms-barred entries now carries `cache: false`, so if a
utility or counsel ever allows a reading, nothing of it is stored and the
state is never read in the background (the Site Finder's own rule).

### SMECO: switched on (2026-12-09)

SMECO's own page (`smeco.coop/services/solar-net-metering/`) links its
"Interactive Solar Hosting Capacity Map", a short link to the web map
`3a9b5e720dac470b9634e9c7cf9f922e` ("SMECO HOSTING CAPACITY MAP 10-29-24"),
whose one layer is `SMECO_2024_CIRCUITS_101024/FeatureServer/1`: lines, one
row per section, fields `SubId`, `FeederId`, `SectId`, `MaxCapacity`. SMECO's
popup ("Hosting Capacity Information") shows exactly those four, `MaxCapacity`
to one decimal, and the legend colours it 0-1, 1-2, 2-4, 4-6, 6-8 and
8-10 MW, so the unit is MW. The layer's own statistics: 292,971 sections,
lowest 0, highest exactly 10 (2,591 sections at 10; 4,445 at 0; none blank).

Read through the door's own probe (`hosting-capacity.js probe`, the entry
switched on in memory only), 2026-12-09:

| Point | Radius | Answer |
|---|---|---|
| Leonardtown (38.2912, −76.6355), the test point | 60 m, 9 sections, 2.7 KB | LEONARDTOWN 5122 (substation LEONARDTOWN #2), section 125.22320C18, 10 m away: **3.5 MW → 3,500 kW**. LEONARDTOWN 5123, section 124.1721910.1C19, 64 m: 1.1 MW |
| Hughesville (38.5330, −76.7840), beside the substation | 60 m, 17 sections, 4.2 KB | Three feeders within 26 m: HUGHESVILLE 3013 at 9.8 MW (12 m), 3014 at 9.6 MW, 3024 at 10 MW |

The whole door at Leonardtown names SMECO from the national territory layer
(EIA 17637, one candidate, confident) and says: the figure is published "for
generation (export) only; the charging side is not published", "no queue is
published with this figure, so nothing was subtracted", and "this is not a
storage figure". `scripts/check-hosting-sources.js` (unchanged, the entry
switched on in memory) answered at the test point with every field it reads.

How it is read (`readSmeco`, small, the same shape as Rockland's section
reader): the circuit is the feeder, the reading is the section nearest the
point on that feeder (never the feeder's best or worst section), MW × 1000.
Honesty notes:

- **A figure, not a band.** The map draws bands; the popup prints the
  section's value. The value is read. 10 MW, the highest value the map
  carries, is read as the 10 it prints: nothing says it means "10 or more",
  so no such band is made of it.
- **A 0** is read as 0. Whether SMECO means no room or a section it did not
  study is not said anywhere on the map.
- **Old.** The map was published 2024-10-29 on the system as of June 2024.
  Every reading carries that date and one flag saying so. SMECO's account
  also holds a web map titled "SMECO HOSTING CAPACITY MAP 10-8-26" (a
  feeder-level kW figure). SMECO's page did not link it on 2026-12-09, the
  account holds drafts, and a map a utility has not linked is not published:
  **it was not read**. When SMECO's page links it, the scout re-wires.
- **Generation only**, on the 15 kV system, with the solar connected when
  the model was built counted in; SMECO says the value is not the exact
  amount that can be injected at a point.

**Switched on, the same day, on the owner's word** (Tommy: "Yes, switch SMECO
on"). In one change: `status: 'verified'` on the `smeco` entry, `'smeco'` on
`BULK` in `api/_lib/listing-circuit.js` (a wired Maryland utility off that
list would have taken Maryland out of the background pass), and the note's
"not switched on" sentence dropped. Read live after the change, through the
door the Site Finder uses (`mode: 'storage'`), each a one-point lookup:

| Point | Answer |
|---|---|
| Leonardtown (38.2912, −76.6355) | LEONARDTOWN 5122, 10 m: 3,500 kW, generation |
| Waldorf (38.6246, −76.9391) | WALDORF 2214, 14 m: 700 kW, generation (the territory maps also name Dominion here; SMECO's own map answered) |
| California, MD (38.3004, −76.5074) | ST. ANDREWS 6013, 6 m: 8,100 kW, generation |

`npm run check:hosting -- smeco` answers at the test point with every field.
The terms stay `review`: no bar on reuse or automated reads is stated, the
waiver and indemnity are quoted in `termsNote`, and the legal reading is
still owed, as for every other entry marked so.

Two things the switch needed in the Site Finder, in the same change:

- **Answers already kept.** 1,071 Maryland listings had been told an hour
  earlier that their utility published nothing here, and such an answer was
  kept thirty days. A reading now carries the registry it was taken under
  (`hs`); where maps are wired, an answer with no figure from an older
  registry is asked again, and a finished set is walked again when the
  registry changes (`listing-circuit.js due`, `signature`).
- **Room.** The readings store held 14,400 a set and Ohio is 15,160
  listings. It holds 28,800 now (16 documents a set); a reading kept under
  the old count is still read.

### Dominion: a point can be asked; the disclaimer bars it

The primary layer (`Primary_Hosting_Capacity_Available_EB/FeatureServer/6`,
"Updated: 08/11/2026", fields `LIMIT_VAL`, `Line_Voltage`,
`OPERATINGVOLTAGE`) answers an envelope query with `returnGeometry=false` in
about 2 KB. Read that way on 2026-12-09: Glen Allen, Virginia answered at
60, 150 and 400 m with two lines' bands; Roanoke Rapids, North Carolina
answered with nothing inside 150 m and one line's band inside 800 m (so
North Carolina is on the same layer); Elizabeth City, North Carolina had
nothing inside 800 m. Dominion's page reads its own colours the same way a
band must be read: a line coloured "up to 8 MW" does not have room for a
10 MW project, and the analysis leaves out projects not yet connected.

If Dominion ever permits it, the reading is the band's own words ("Up to
8 MW": 0 to 8,000 kW, judged at its low end, 0, never the 8), with no feeder
and no distance (the lines are state-wide multipart features: the same query
with geometry is megabytes, and without it the distance to the line is not
known). That needs one small option on the ArcGIS reader (ask without
geometry, fold the lines found into the lowest band and name the others). It
is not built.

It is not wired because the disclaimer the tool opens on, which Dominion's
page says applies to all use of the tool, limits it to authorized users and
prohibits disclosing, copying, publishing or distributing its contents or
results. The governing sentences are quoted in the entry's `termsNote`.
**Said plainly:** while testing whether the service clips geometry, two
requests each returned about 2.7 MB of Dominion's line geometry. They were
discarded; it was not intended and is not repeated.

### PECO: a load figure per quad; the terms bar it

`PECO_Available_Distribution_Capacity_Map`, layers 0 (major quad) and 1
(minor quad), field `NET_AVAILABLE_CAPACITY`, labelled "Available Capacity
(MVA)" in PECO's popup. Philadelphia City Hall answered on 2026-12-09,
attributes only, with its minor and its major quad and one MVA figure each.
It is load, at 34 kV and below, for commercial customers, updated yearly
(data last edited 2025-04-29). The DER viability map (re-read: modified
May 2026) is still a score with no kW.

The map opens on terms ("By viewing the map below, you agree") whose
governing sentence is in the entry's `termsNote`: not to be reproduced, used
in any other medium or distributed, and not used for any purpose but
identifying sites for additional load. The registry said `terms: 'public'`
before those terms were read; it now says `review`.

### BGE: the terms, read again

Read on the map's own opening panel on 2026-12-09 (web map "BGE Hosting
Capacity Map - Updated 10/15/2026"); bge.com's page carries only an accuracy
disclaimer, says the map is in kW and updated quarterly, and that an area
marked "CONTACT BGE" needs a pre-application request. The governing sentence
is in the entry's `termsNote`. It limits the tool to identifying sites for
DER and forbids reproducing it or using it in another medium. It can be read
two ways: as allowing a siting lookup (which is what the door does), or as
barring any copy outside BGE's own map. Choosing between them is a legal
reading, so BGE is **not wired on a guess**. If BGE or counsel allows it:
one on-demand lookup, shown with attribution and BGE's map linked, nothing
stored (`cache: false`, as SDG&E), never the background pass. No new BGE
point was read on this pass.

New on BGE's account: a **Targeted Energy Storage** map (modified
2026-11-25): where storage is suitable and its seasonal charging and
discharging windows, by grid, with no kW and the same terms clause. It is
named in BGE's note and is not a capacity figure.

### One more look for a new map (2026-12-09)

| Utility | Read | Found |
|---|---|---|
| PPL Electric | its customer-owned generation FAQ | Unchanged: it publishes no hosting capacity maps and no feeder figure. `none` |
| Duquesne Light | its customer-owned generation page, in a browser (it now lands on its application portal) | Application levels and fees, `Interconnection@duqlight.com`. No map. `none` |
| Met-Ed, Penelec, Penn Power, West Penn | FirstEnergy's Pennsylvania page; FirstEnergy's ArcGIS Online account (92 public items) | Maps for New Jersey, Maryland and Ohio only. `none` |
| Mon Power, Potomac Edison (WV) | FirstEnergy's West Virginia page; the same account | Nothing for West Virginia. `none` |
| Appalachian Power (VA, WV) | its renewable page; AEP's grid | Its hosting-capacity address still does not exist; AEP's grid holds Michigan and Ohio cells only. `none` |
| Rappahannock Electric Cooperative | its renewable energy page | No map; "let REC help you get interconnected". `none` (Virginia's co-op group) |
| NOVEC | its net metering pages (found by search) | The SCC's rules and its tariff; no map. `none` (group) |
| Northern Neck Electric Cooperative | its SGI Interconnections page | A link to the co-op association's interconnection portal; no map. `none` (group) |
| East Kentucky Power Cooperative | its site | A generation and transmission co-op; no distribution map. Its member co-ops were not checked one by one. `none` (Kentucky's co-op group) |
| Ohio and other large PJM co-ops, Old Dominion Electric Cooperative | ArcGIS Online and web search | Nothing found. Not checked one by one |
| Dominion in North Carolina | Dominion's layer | On the same layer as Virginia (above); same decision |
| The DOE atlas | energy.gov (page updated 2026-01-26; its table marked July 2025) | Lists no utility in Pennsylvania, West Virginia, Kentucky, Ohio or Indiana. It lags: Ohio's maps exist and are wired |

A search result described a Pennsylvania PUC proceeding asking whether the
utilities should publish hosting capacity maps. The document itself could
not be read on this pass, so it is a lead and nothing is claimed from it.

### What the third pass did not settle

- **SMECO**: whether it is read in the background with Maryland (the owner);
  the waiver and indemnity in its disclaimer (counsel); what a 0 means.
- **BGE, PECO, Dominion**: permission from the utility, or counsel's reading
  of each clause. Until then a listing there names its utility and links its
  map.
- **What this file printed before.** The first and second passes printed
  one reading each from BGE, PECO and Dominion. They are out of the current
  text and remain in this public repository's history; whether that needs
  anything more is counsel's.
- Choptank was not re-read (it publishes no figure).
- `MERGE.md` still names the registry as `…12-09.2`; it was being edited in
  another session and was left alone.
- The full live check of every wired source was not re-run on this pass:
  no wired source was touched.

## Fourth pass (2026-12-10): every figure set beside ComEd's

Tommy, with New Jersey, Delaware and Maryland on the map and the rest blue:
"verify specifically that these numbers for hosing capacity are correct it
needs to be apples to apples on how we are doing it in comEd verses what we
are showing in the other states".

**Checked.** Each utility on the background allowlist was asked at its test
point and the answer set beside the raw attributes its map returned (ComEd,
Pepco, Delmarva, Potomac Edison, ACE, PSE&G, JCP&L, Rockland, SMECO, Ohio
Edison, The Illuminating Company, Toledo Edison, AEP Ohio, Duke Energy Ohio,
AES Ohio, I&M, Consumers, DTE, Duke Energy Carolinas and Progress). Units,
field and rounding matched everywhere. Fourteen New Jersey listings that read
0 kW were asked again with every field: PSE&G's own `capacity_remaining` is 0
on those service points (or its `TotalAvailabilitySymbol` is), with thousands
of kW on the other side. The zeros are the utility's.

**What ComEd's figure is, and what the others are.**

| | battery figure | queue |
|---|---|---|
| ComEd | since 2026-12-29 its net load capacity, `EV_HC_kW`: in the Site Finder (eighth pass) and at the national door (tenth pass). `BESS_HC`, the smaller of its generation and load figures, is kept beside it | generation in queue: off the generation side, shown beside it, never taken off the load side (eighth and tenth passes) |
| FirstEnergy Ohio (Ohio Edison, CEI, Toledo Edison) | its own battery map | generation in queue subtracted |
| Rockland | its own storage charge and discharge sections, the smaller | feeder queue shown, not subtracted |
| Pepco, Delmarva, ACE | the smaller of generation and EV load | pending generation, off the generation side (below) |
| PSE&G | the smaller of generation and load | already in PSE&G's figure |
| JCP&L, AEP Ohio, Duke Energy Ohio, AES Ohio, I&M, DTE | the smaller of generation and load | circuit queue shown, not subtracted |
| Potomac Edison, SMECO, Consumers, Duke Energy Carolinas and Progress | **generation only**; no load figure is published | as published |

**Three things were wrong.**

1. *The queue came off the wrong side.* Where the battery figure is the
   smaller of two sides and the utility publishes pending generation (Pepco,
   Delmarva, ACE), the queue was subtracted from the smaller side, whichever
   it was. Pending generation uses generation headroom: Rockville 14860 read
   3,130 − 27 = 3,103 kW where 12,851 − 27 leaves far more than the 3,130 kW
   load side, and a circuit with more queued than its load side read 0. Now
   the queue comes off generation and the smaller of what is left is the
   figure (`normalize`). A utility's own battery figure keeps its queue as
   before. `REREAD` names the three utilities so the Site Finder asks their
   kept figures again.
2. *I&M was never asked in Michigan*, the one state its map covers. Both
   national territory copies leave it out of Michigan (Benton Harbor,
   St. Joseph, Buchanan: Midwest Energy Cooperative and the City of Niles;
   Three Rivers: nothing), so the co-op was named with confidence and 573 of
   587 Michigan listings read "no published figure". `GAPS` in
   `utility-territory.js` adds I&M as a candidate inside its Michigan box;
   its own map decides, and the answer is not confident while a co-op the
   maps name could be the wire. Of eight such listings asked again, five now
   carry a figure. In Indiana, where I&M maps nothing, it is no longer asked
   (`mapped: ['MI']`; six empty queries a listing) and the answer says
   "publishes hosting capacity for Michigan only", not "no circuit within
   150 m".
3. *Wyandotte's stand-in polygon covers Detroit.* One city's national
   polygon reaches downtown Detroit, Dearborn and Livonia. It is on `COARSE`
   now: weak outside Wyandotte, a candidate inside it.

**What the card says now.** Under the figure: "Generation side only" where
no load figure is published; "No load capacity, so no battery figure" with
the generation figure where the load side is 0 (Delmarva DE0143: 3,893 kW of
generation, 0 MW of load); the two sides by name where the smaller is taken.
The pill reads "kW of generation capacity" on a generation-only map. The
hold warning names the record's own utility (it said ComEd on a Delaware
address), and a circuit with nothing left no longer reads "The full 0 kW is
available."

**Not settled.** Whether FirstEnergy's battery figure should lose generation
in queue when what limits it is "Thermal for Load" (AETNA # COLLEGE: 160 kW
less 610 kW queued reads 0). It follows ComEd's rule and FirstEnergy's own
warning that queued projects "may take up capacity", so it is left. A
generation-only figure is still the dot's number; the card and the pill say
which side it is.

## Fifth pass (2026-12-10): BGE, PECO and Dominion are read

The owner's decision, in his words: "dont need permission just do lookups use
an api feed and re create the map over ours, that isnt any differrent than
comed, this is public infomration and should b accesible they are jsut
preventing the resale of this data and we are not selling it, get the data put
it into the tool and basically just recreate it".

The three maps the third pass held back are now read exactly as every other
utility's is: **one point lookup per site**, through the national door,
attributed to the utility and linked to its own map. Registry
`hosting-sources-2026-12-10.2`; all three are on `listing-circuit.js BULK`, so
the Site Finder's background pass reads Maryland, Pennsylvania, Virginia and
North Carolina listings with them.

**What is still owed.** Each entry is still `terms: 'review'` and its
`termsNote` still quotes the sentence of the utility's own terms that governs,
then says it was wired on the owner's decision and that legal sign-off on that
reading is owed. The three are not alike. BGE's and PECO's terms limit the use
of the map to identifying sites, which is the use here. **Dominion's are
wider**: its tool is offered "TO AUTHORIZED USERS ONLY" and bars "disclosure,
copying, publication or distribution of the contents or results"; that is more
than a bar on resale. **The Site Finder is not a paid product** (corrected
2026-12-10, Tommy: "site finder is not a paid product, it is now only for the
use of solela which is my company we are not engaging with other organizations
on this proprietary ip"): it is used inside Solela only, and these utilities'
figures are not sold, published or passed to another organization. An earlier
version of this page said it was part of a paid product; that was wrong.
Since 2026-12-29, on the owner's decision, Wolf Industrial Partners' portal
opens the same tools on the same terms: used for its own siting, not sold.
It is a second organization, so the open question below now covers it too.
Internal use narrows the question and does not answer it: Dominion's wording
covers the results of using its tool, whoever reads them. This is
recorded, not resolved. None of the three utilities' figures is printed in
this repository (it is public); the tests use made-up rows in each utility's
field names.

| Utility | What it publishes | How a site is read | What the card says |
|---|---|---|---|
| **BGE** (MD) | The lowest and highest remaining generation hosting capacity (kW) of the line segments in a grid block, on five grids from about 100 m to 1.6 km (2026-10-15); an EV load map, lowest and highest MW per square of about 400 m (March 2025); a list of restricted feeders with the kW each is restricted to | The 100 m block at the point for generation, the load square for load, both as RANGES judged at the low end; the battery figure is the smaller side. A restricted feeder passing within the search caps the figure (the tightest of several), with BGE's feeder and substation named and "whether it serves the address is BGE's to say" | "BGE grid block N", the range, and which side is smaller. Where no BGE line is within 150 m only the load square answers ("BGE load square N", load side only) |
| **PECO** (PA) | One net available capacity figure per quad, MVA, **for load only** (April 2025): minor quads of about 200 m by 130 m, major quads of about 1.6 km by 1 km | The minor quad at the point, MVA read as kW; the major quad only where no minor quad is drawn, and said to be one. A negative figure is 0 and flagged. No generation or storage figure exists to read | "PECO quad N", "kW of load capacity", and that nothing says whether a battery can export |
| **Dominion** (VA, NC) | A capacity RANGE per three-phase line section, generation (solar) only: "Up to 1, 4, 8, 16, 20 or 24 MW" (2026-08-11). A line with nothing left is not drawn at all. Its EV map is, in Dominion's words, not to be used "to evaluate, site, or submit requests for other types of loads" and is not read | The lines within 60, 150, then 400 m, **attributes only** (`attrsOnly`: Dominion's service returns each line state-wide, about 3 MB with geometry, about 2 KB without). Of several ranges the lowest is the reading and the others are named. A range is judged at its LOW end: "Up to 8 MW" is the range above "Up to 4 MW", so 4,000 kW, never 8,000; "Up to 1 MW" is 0 to 1,000 kW | "Dominion line section", the range in Dominion's words, generation side only. A range that starts at zero reads "Under 1,000 kW", never "No capacity": the card counts 0 kW and says the range |

**The low end of Dominion's range is this project's reading of its legend**,
taken from Dominion's own example (a section coloured for "up to 8 MW" would
not have room for a 10 MW generator). Dominion does not publish where inside a
range a line sits. No line within 400 m is "none here", never a zero.

**New in the registry.** `attrsOnly` (a layer asked without its shape; the
distance to it is then unknown, and the reading says "a line passes within
about N m of this point; its exact distance is not read"); `fold` (several
rows of one layer made one reading: Dominion's lowest range, BGE's tightest
restriction); `cell` (the publisher's own name for a grid cell); `draw` (the
layer to draw for a map view of a given size); `fallbackOn: ['empty']` (PECO's
major quad, asked only where the minor quad is empty).

**A reading with no feeder has its own ledger key.** BGE's blocks, PECO's
quads and Dominion's lines name no feeder, and the door keyed every id-less
reading of a utility as `utility:`, so one hold would have stood against every
listing of that utility. The key is now the publisher's cell
(`bge:<block>`, `peco:<quad>`), else the point to about 100 m
(`dominion:@lat,lng`). A listing's kept reading carries the cell's name and
the published range (`circuit.name`, `circuit.band`), and the card shows both
(`natRangeHtml`; the note also now shows for AEP's "7,500 kW or more" and for
Duke's and Consumers' cell ranges).

**Drawn.** BGE's blocks and PECO's quads are drawn under the pins on the grid
that suits the view (about 1,200 shapes or fewer: BGE's 100 m blocks up close,
a coarser grid of the same figures further out; PECO's minor quads, then its
major quads). PECO's are load capacity and the legend and the tooltip say so.
**Dominion's lines are not drawn**: its service cannot return the lines in a
view without returning each whole line. One count request says whether it has
lines in the view, and the legend then says they cannot be drawn and that a
site's card carries its range.

**Checked live, 2026-12-10**, 21 points through the door against the raw
attributes each service returned: eight in BGE's territory (one on a restricted
feeder, which read its restriction; one rural point with only a load square;
one that is Delmarva's and answered as Delmarva), six in PECO's, seven in
Dominion's (one in North Carolina with no line within 400 m: none here).
`node scripts/check-hosting-sources.js bge,peco,dominion` answers at each test
point with every field it reads. `scripts/tests/thostingsources.js`,
`tests/hosting-layer.test.js`, `tests/listing-circuit.test.js`,
`scripts/tests/tsitefinderside.js`.

**Still nothing to read** (no published figure): PPL, Duquesne Light and
FirstEnergy's Pennsylvania companies; West Virginia; Indiana outside I&M's
Michigan map; Kentucky; Tennessee.

## Sixth pass (2026-12-10): the read that never finished, Verify, and AEP's stations

Tommy: "i dont see the wv data yet, also if the sites are not confirmd it
should say verify for instance if its not a direct feed from the utility it
needs to let us know, but also you honestly should find a way around that".

### Why West Virginia was empty: the readings store, not the utilities

Pennsylvania (12,099 listings), Tennessee (466), Virginia (7,618) and West
Virginia (1,272) had never been read at all, and Ohio sat at 4,832 unread
whatever the pass did. The cause was in `api/_lib/listing-circuit.js`:

- The store keeps a set's readings in 16 documents, chosen by a hash of the
  listing id. The hash multiplied in a JavaScript number
  (`(h * 16777619) >>> 0`); the product passes 2^53 and loses its low bits,
  so `% 16` put about a third of every set in document 0, a third in
  document 8 and most of the rest in 4 and 12.
- A document held 1,800 readings. Ohio put 3,414, 2,404, 3,327 and 2,429
  listings in those four documents: exactly 1,614 + 604 + 1,527 + 629 = 4,374
  of its 4,832 unread listings were readings dropped as fast as they were
  kept (read in production, 2026-12-10 17:04 UTC).
- The pass walks the sets in order and comes back to a set until it is done.
  Ohio was never done, so the four sets after it were never reached.

The hash is now `Math.imul` (exact): 15,161 listings are about 950 a
document. A document is also kept under 960,000 bytes of readings whatever the
count (1,800 full readings are just over the 1 MiB a Firestore document
holds; the count is 1,500 now), because one refused write would stop a set
for good. A reading kept under the old hash is still read (load reads every
document, the newer copy wins) and moves to its own document the next time
it is kept. `tests/listing-circuit.test.js` holds the spread and the byte
bound.

### Verify: what is a direct utility feed and what is not

`listing-circuit.js verifyOf` is the one rule. A figure is a **direct utility
feed** only when the utility names a feeder, that feeder is resolved at the
address, the utility itself is not in doubt, and it is one figure from a map
not over a year old. Anything else carries its reasons on the row
(`circuit.verify`), and the pill, the map bubble, the dot's ring, the card
and the export's *Capacity read* column all say **Verify** and why:

| code | what it means | who it marks today |
|---|---|---|
| `feeder` | not resolved at the address, and the figure is an area's (a grid cell, a quad) or names nothing | BGE, PECO, Dominion, every Ohio utility's grid, I&M, Consumers, Duke's blocks |
| `address` | not resolved at the address: the nearest circuit, transformer or line | JCP&L's transformers, a line past 60 m; ComEd's block-grain rows |
| `range` | the utility publishes a range; the figure is its low end | Dominion, BGE, grid-block sources |
| `utility` | more than one utility may serve the point | overlaps |
| `old` | the map is over a year old | SMECO (October 2024) |
| `station` | no circuit figure at all: a transmission station's figure | the AEP companies below |

"The smaller of the two published sides" is not a reason: both sides are the
utility's own figures.

A figure the utility ties to its own point AT the address is direct whether
or not it names a feeder there (corrected the same day: PSE&G's service
point within 75 m put 4,201 New Jersey listings under Verify for want of a
feeder name; read in production through the export's *Capacity read*).

### AEP's transmission stations, where AEP publishes no circuit map

No West Virginia utility publishes distribution hosting capacity (read live
2026-12-10: AEP's distribution grid service carries Michigan and Ohio only;
FirstEnergy's public services carry New Jersey; Mon Power and Potomac
Edison's West Virginia side publish nothing). AEP does publish
**transmission** capacity: the public service behind its "Ohio Transmission
Capacity" dashboard (`Transmission_Capacity_Data`, edited 2026-10-13) carries
a load hosting limit in MW for each transmission bus of every AEP company:
Ohio, West Virginia, Virginia, Indiana, Michigan, Kentucky and Tennessee.
AEP presents a dashboard for Ohio only; the other states are in the same
public service, with no description and no terms on the item.

`hosting-sources.js STATIONS['aep-tx']` reads it, one point lookup per site
(the stations within 40 km; AEP's service refuses a distance query with no
`outSR`), for a point whose utility is an AEP company with no circuit map
(Appalachian Power, Wheeling Power, Kentucky Power, Kingsport Power, and
Indiana Michigan Power outside its Michigan map) and **only where no circuit
figure was read**. It rides beside the answer (`answer.station`): the
nearest station by straight line, the voltages of its buses, its load limit
and the distance.

What it is not, and every surface says so:

- not a circuit: never a listing's kW, never in a filter, a size, a hold or
  "available"; the pin carries it as MW in its own field and its own colour;
- not a battery figure: it is a load limit on the transmission system;
- not this site's supply: nothing says the site is served from that station;
- always marked Verify, with AEP's own map linked.

Still nothing to read, checked the same day: Mon Power and Potomac Edison in
West Virginia, PPL, Duquesne, FirstEnergy's Pennsylvania companies, UGI,
Indiana outside I&M, Kentucky outside Kentucky Power, and Tennessee's local
power companies. A map behind a sign-in or a bot check is not read.

### Who serves West Virginia (2026-12-10, the same day)

Read on the live page once the stations were out: the national territory
layer named **Black Diamond Power** first at Kanawha Boulevard in Charleston
and in downtown Beckley (313 of the catalogue's 1,272 West Virginia
listings), and **Hagerstown Light Department**, a Maryland city's utility, in
Martinsburg (47). Both polygons are stand-ins far wider than the utility.
Both are on `utility-territory.js COARSE` now: weak and last outside their
own city, so Charleston and Beckley read Appalachian Power and Martinsburg
reads Potomac Edison. Registry `hosting-sources-2026-12-10.4`, so every
listing with no figure is asked again and takes the corrected name.
Black Diamond's real pockets (parts of Clay, Raleigh and Wyoming counties)
now read Appalachian Power with Black Diamond listed to confirm: the public
layers cannot draw them.

## Seventh pass (2026-12-23): ComEd's two sides, and a zero on one of them

The owner, of 939 Bunker Hill Rd in Albany, Illinois, with ComEd's own map
beside the Site Finder's card: "make sure in the site finder that the
information here is correct, we need to properly reflect the net load
capcity for bess". ComEd's map said Estimated Net Generation Capacity 0 kW
and Estimated Net Load Capacity 2,810 kW for circuit H321. The card said
"No capacity", "Not this one — no capacity left on this circuit" and "the
circuit is full".

**What ComEd publishes.** Three figures a circuit, read live on 2026-12-23
from its December 2026 service and from the web map behind its viewer:

| ComEd's field | What ComEd's map calls it | What it is |
|---|---|---|
| `PV_HC_kW` | Estimated Net Generation Capacity | room for generation: solar, or a battery discharging |
| `EV_HC_kW` | Estimated Net Load Capacity | room for new load: a charger, or a battery charging |
| `BESS_HC` | not printed; the map is coloured by it | the smaller of the two |

`BESS_HC` equals the smaller of the other two on 5,529 of the 5,530 circuits
on the address-resolved layer (the one that does not, W109, publishes 232.2
kW of generation, 0 kW of load and 232.2 kW as its battery figure). On 2,468
circuits generation is 0 and load is not: 3,757,100 kW of net load capacity
that read as "No capacity".

**What was wrong.**

1. *The heading.* The page printed `BESS_HC` under "Estimated Net Load
   Capacity" (`COMED_LABELS` in `omega-comed-layers.js`), so the card's "net
   load capacity" was the battery figure: 0 kW on H321 where ComEd says
   2,810. The estimator's packet carried the same figure as `netLoadKw`.
2. *A zero on one side read as no capacity at all.* The pill, the badge, the
   verdict, the next step, the hold note and the ledger's status all spoke of
   a full or taken circuit ("Circuit taken · Existing claims consume the
   circuit" on a circuit nobody had claimed).
3. *The queue went missing in the page's own reader.* ComEd renamed
   `Feeder_Q` to `FDR_Q` in December 2026. The server and the same-origin
   proxy translate it (`comed-service.js`); the page's `interpret` read the
   old name alone, and never read `Queue_RD`, the queue report's date.
4. *A listing kept the battery figure and nothing else.* The background pass
   (`circuit-attribution.js`) wrote `nameplate` and `queue`, so a listing's
   card could not say which side a zero was.
5. Found on the same card and corrected: the utility was named twice
   ("ComEd · ComEd · PJM"); the queue row showed what the ledger had taken
   off the figure (0 kW on a circuit that publishes 0) in place of ComEd's
   own 34 kW; the utility lookup's distance to the circuit was headed
   "Buffer distance" (ComEd's buffer is 150 ft; the lookup's figure is 0 ft
   on the circuit); and an address west of the page's rough ComEd box kept
   the note "This point is outside ComEd's map" under ComEd's own answer.

**What the card said from that day** (until 2026-12-29: the eighth pass
sizes the battery on the load side, and H321's card reads 2,810 kW). For
H321: an amber pill "No generation capacity
on H321 · 2,810 kW net load capacity" (short: "No generation · 2,810 kW
load"), the badge "No generation capacity", "Not for a battery that exports
— no generation capacity on H321", and the next step "Ask ComEd what
exporting on H321 would take. Its 2,810 kW of net load capacity still fits a
load, or a battery that only charges." The report card prints the three
figures in a row (Net generation capacity · discharging, Net load capacity ·
charging, Battery, both ways · the smaller), ComEd's record in the order its
own map prints it, and the meter reads "0 kW both ways … 2,810 kW load side"
with no bar drawn on a 0 kW figure. The pin on the map is amber and reads
"Load 2,810 kW" (it was a grey, struck-out "0 kW"); a listing's pin says the
same from two more elements on the server's pin (`pinsOf` [13] which side
still has capacity, [14] its kW; `circuit-attribution.js standing`). A
circuit with nothing on EITHER side still reads "No capacity left" and keeps
its struck-out pin. The same rule covers a utility whose load side is the
zero (Delmarva DE0143: "Gen 3,893 kW"), in that utility's own words: "net"
is ComEd's. The phone app says the same on its pill and its pin.

**What did not change that day** (replaced on 2026-12-29: see the eighth
pass). The figure a battery was sized, held and filtered on stayed ComEd's
own two-way figure, less its queue: the smaller side set it (the rule of the
fourth pass, and ComEd's own colour). A circuit with 2,810 kW of load
capacity and no generation capacity was therefore still 0 kW for that
battery; the card said why, and what the circuit did have. The owner was
asked which figure a battery should be sized on.

**How the two sides reach a card.**

- A searched address inside the page's ComEd box: the page's own reader,
  whose record carries all three figures (`recordFromLookup`).
- A searched address outside that box, ComEd's included (Albany is west of
  it): the national door, which lays the sides as `published` (`comedShape`).
- A listing: `circuit-attribution.js` ladder 4 keeps `published` (`FEEDER`,
  `SS_N`, `PV_HC_kW`, `EV_HC_kW`, `BESS_HC`, `Feeder_Q`; a figure ComEd
  leaves blank is left off, never a zero). Rows an earlier ladder attributed
  carry no sides and are asked again: the manifest counts the rows still
  owed (`circuitsDue`), which brings the scheduled worker back until none is
  left, however many calls that takes. A publish carries `published` only on
  a row a server pass attributed, figures only; an upload cannot name it.
  Until a row is read again its card gets ComEd's live record when it is
  opened (`verifyRecord`), and then says the same thing.

**Not settled that day** (the first two were settled on 2026-12-29: the
eighth pass).

- *ComEd's queue.* The figure was `BESS_HC − Feeder_Q`. Since `BESS_HC` is
  the smaller of two sides and the queue is generation in queue, the rule
  the fourth pass gave Pepco, Delmarva and ACE would be
  `min(max(0, PV_HC_kW − Feeder_Q), EV_HC_kW)`. Measured on 2026-12-23 the
  two differ on 100 circuits; 36 read 0 kW today where something would be
  left; the territory's total goes from 1,498,938 to 1,586,571 kW. It moves
  the size on those circuits in three places (the registry's ComEd reader,
  `circuit-attribution.js pick`, `omega-comed-layers.js capacityOf`), so it
  waited for the owner's word. The eighth pass sizes on the load side,
  which no queue comes off, so the question no longer moves a figure in the
  Site Finder; the national door's ComEd reader still subtracts it.
- *A battery that only charges.* Nothing sized one on the load side. The
  card named the load side's kW and stopped there.
- *Settings › Circuit product* re-shaded the map by the generation or load
  figure and did not re-size the cards.

Held by `scripts/tests/tcomedsides.js`, `scripts/tests/tsitefinderside.js`,
`tests/circuit-attribution.test.js`, `tests/site-catalog.test.js`, and in
Chromium by `scripts/test-sitefinder-ui.js` (the real national door on a
stand-in network, and the page's own reader through the proxy's shape) and
`scripts/test-sitefinder-app.js`.

## Eighth pass (2026-12-29): on ComEd a battery is sized on the net load capacity

The owner, asked whether a battery on H321 should be sized on its 2,810 kW
of net load capacity or stay at the two-way figure: "Use net load".

**The rule.** On ComEd's wire the Site Finder's battery figure is ComEd's
Estimated Net Load Capacity (`EV_HC_kW`), as ComEd's own map prints it.

- *Wherever ComEd publishes a load side*, not only where the generation side
  is zero: two circuits with the same load capacity read the same figure,
  whatever their generation side says.
- *The queue does not come off it.* `Feeder_Q` is "Feeder DER in Queue":
  generation waiting to connect. H321 reads 2,810 kW, as ComEd prints it,
  not 2,810 − 34. The queue is shown beside the generation side.
- *A blank is not a zero.* Where ComEd leaves the load side blank the figure
  is `BESS_HC` less the queue, as before, and the row says which figure it
  carries (`sized`: `load` or `storage`). A circuit with no figure at all
  has no size; it was read as 0 kW. No circuit is in either case today.
- *The generation side is still said.* A battery that discharges to the grid
  uses that side too. The card, the verdict, the notes, the study and the
  phone each say what it has, in amber where it is zero or wholly taken by
  the queue, with whom to ask. It is a fact about the circuit, never a stop.
- *No load capacity is the stop.* A circuit with generation capacity and no
  load capacity (W109: 232 kW beside 0 kW) reads "No load capacity on W109 ·
  232 kW net generation capacity": a battery there has nothing to charge
  from. Nothing on either side still reads "No capacity left". *(The ninth
  pass, the same day: neither is a stop any more. Both read Under review, in
  amber, to verify with ComEd.)*

**What it moves**, measured on the address-resolved layer as read on
2026-12-23 (5,530 circuits; every one publishes all three figures):

| | before (`BESS_HC` − queue) | now (`EV_HC_kW`) |
|---|---|---|
| Circuits with a battery figure above 0 kW | 2,651 | 5,266 |
| Circuits at 100 kW or more | 2,227 | 4,801 |
| Sum across the territory | 1,498,938 kW | 7,683,970 kW |

4,494 circuits read more, one reads less (W109, 232 kW to 0 kW) and 1,035
are unchanged. 2,616 circuits that read 0 kW now carry a figure. 264 still
read 0 kW: 182 with nothing on either side and 82 with generation capacity
alone. **Of the 5,266 with a figure, 2,580 have no generation capacity left**
(2,468 publish 0 kW; on 112 the queue takes all of it), 1,840 have less
generation than load capacity and 846 have at least as much. The first group
is the one the amber line is for: a battery there can charge and serve the
building, and what discharging to the grid would take is ComEd's to say.

**Where the rule lives.** Three readers size a ComEd battery, one rule:

- `omega-comed-layers.js sizeOf` / `sizeOfRecord` / `capacityOf`: the map the
  page reads itself, and a row sized again from the record it carries.
- `api/_lib/circuit-attribution.js sizeOf`: the scheduled worker's listing
  pass (`circuit.sized` on the row, kept by the publish sanitiser).
- `api/_lib/listing-circuit.js applyTo`: ComEd answering through the
  national door, as it does west of the page's ComEd box (Albany). The
  allowlist is `LOAD_SIZED`: ComEd alone in this pass, every utility with a
  published load side from the ninth.

`scripts/tests/tcomedsides.js` runs seven records through all three and
fails if they part.

**What the card says now.** For H321: the pill "2,810 kW of net load
capacity on H321" (short: "2,810 kW free"), the battery sized on 2,810 kW,
and under the figure, in amber, "Net generation capacity 0 kW · 34 kW in
queue". The report card's rows read Net generation capacity · discharging,
Net load capacity · charging · sizes the battery, Both ways · the smaller of
the two, and the queue as "generation, not taken off the load side"; the
meter reads "2,810 kW load side". The verdict carries one open item, "no net
generation capacity on H321 — ask ComEd about export", and no blocker. The
pin is the plain figure, and a listing's pin says which figure it is from two
more elements on the server's pin (`pinsOf` [15] the figure is the load
side, [16] what the generation side publishes). The phone app says the same,
with one line under its pill. Settings › Circuit product: Battery and Large
load now read the same column; Solar reads the generation side less the
queue.

**How a figure sized before the rule changes hands.**

- *A reading the national door stored* (H321's listing) keeps the load side
  it read, and `applyTo` lays it at read time: it switches when this is
  deployed, with no re-read.
- *A listing ComEd's own pass attributed* is read again by the scheduled
  worker (ladder 4, which also brings the two sides; `circuitsDue` counts
  what is owed). Until then the page sizes it again from the sides it
  carries (`resizeRow`), or from ComEd's live record when its card is opened
  (`verifyRecord`).
- *A starred site* is sized again from the record it was saved with.
- *The ledger.* A circuit's entry says which figure it holds (`basis`), in
  this browser's cache and in the shared `circuitCapacity` record
  (`basis`, with `basisAt` equal to `readAt` or it is not trusted). A
  load-side figure replaces one nobody vouched for as that; a later
  both-ways figure never replaces a load-side one. Holds and claims are
  unchanged: what is sellable is the load side less the holds.

**The study follows.** Feasibility 0 and 1 (and Dev Co's local run, which is
the same judge) read a ComEd battery on the load side: "Free for a battery"
is the load side, the reasons say so, and where the generation side is zero
or taken by the queue the recommendation carries the condition to ask ComEd
what discharging to the grid would take. `feasibility.js VERSION` 3.

**What did not change.**

- *Every other utility.* Its battery figure is still the smaller of its two
  sides (fourth pass), and a zero on one side is still named as that side's
  zero (seventh pass). Whether a utility that publishes a load side should
  follow ComEd is the owner's call; `LOAD_SIZED` is where it would be said.
  *(Answered the same day: "Extend to others first". See the ninth pass.)*
- *The national door's verdict.* `hosting-capacity.js`, `hosting-sources.js`
  and `grid-verdict.js` judge a ComEd battery on `BESS_HC` less the queue,
  as before: Omega Prime's Circuit step, Site Map's Grid Check, Site Plan's
  layer and the portfolio screen read that. Grid Atlas prints the three
  figures as published, side by side. *(Its words and its checklist's
  hosting row were corrected in the ninth pass. The door's own judgement
  moved to the load side in the tenth: "Yes, use net load".)*
- *The ComEd Capacity Finder* (`comed-capacity.html`) is its own page with
  its own reader and was not touched. *(Its point panel and deal header
  were, in the ninth pass.)*
- *The estimator's packet* still carries all three figures
  (`netGenerationKw`, `netLoadKw`, `batteryKw`) and now says which one the
  battery was sized on (`sizedOn`).

Held by `scripts/tests/tcomedsides.js`, `scripts/tests/tsitefinderside.js`,
`scripts/tests/tfeasibility.js`, `tests/circuit-attribution.test.js`,
`tests/listing-circuit.test.js`, `tests/site-catalog.test.js`, and in
Chromium by `scripts/test-sitefinder-ui.js` (H321 through the national door
on a stand-in network and through the page's own reader; listings the server
sized, one it has not read again, and one with no load capacity) and
`scripts/test-sitefinder-app.js`.

## Ninth pass (2026-12-29): every utility with a load side, the names, never a no-go, and the storage verdict

The same day, three more things from the owner.

Asked whether to ship ComEd alone or first put the other utilities that
publish a load side on the same rule: **"Extend to others first"**.

Then, with ComEd's own map for 480-484 W 16th St in Chicago Heights beside
the Site Finder's card for it: "we need to make sure the details of net load
capacity is correct and we show the subtation and the feeder etc we are not
giving accurate deatils and this is a huge issue", and of the card: "we need
to make sure we are putting in the score card the right data to select if we
can put a battery on that site and what size". ComEd prints, for that
circuit: Feeder F575, Feeder Alias F3563, Estimated Net Generation Capacity
0 kW, Estimated Net Load Capacity 790 kW, Feeder DER in Queue 0 kW, Battery
Profile exists? Yes, Substation TDC457, Substation Alias S0589. The card in
production read "No capacity", 0 kW, energy score 3, no battery, "Not this
one — no capacity left on this circuit", "F575 · S0589", and headed the
both-ways 0 "Estimated Net Load Capacity". The site had been called a no-go
on it.

And the task that came with it carried a rule: **the tool must never
auto-declare a site No-Go from hosting capacity alone.** Hosting capacity is
verified manually first.

### ComEd's fields

Confirmed from ComEd's own map configuration, not from the names:
`docs/HOSTING-CAPACITY.md`, *ComEd's fields, confirmed*, has the table, where
it was read and the live records it was checked against. In one line:
`EV_HC_kW` is Estimated Net Load Capacity, `PV_HC_kW` is Estimated Net
Generation Capacity, `BESS_HC` is the colour of ComEd's map (the smaller of
the two) and is in no popup; `SS` is the substation and `SS_N` its alias;
`FDR_N` is the feeder's alias; `FDR_BP` is "Battery Profile exists?".

### The names

Every row's `sub` is ComEd's `SS_N`: the alias. It was printed as
"Substation" on the card, the panel, the phone, the study and the exports.
ComEd's substation name (`SS`), the feeder's alias and the battery profile
were never asked for.

- `api/_lib/comed-service.js` asks for all ten fields ComEd's popup prints
  (`FDR, FDR_N, SS, SS_N, BESS_HC, PV_HC_kW, EV_HC_kW, FDR_Q, FDR_BP,
  Queue_RD`). The dataset URL and the `DEC2026` layer are as they were.
- A listing's published record keeps them (`circuit-attribution.js
  publishedOf`: `Feeder_N` where it differs from the id, `SS`, `FDR_BP`),
  and the national door's circuit carries `alias`, `substationName` and
  `batteryProfile`.
- The card reads "F575 · TDC457"; the report card "Circuit F575 · alias
  F3563", "Substation TDC457 · alias S0589", "Battery profile exists? Yes";
  the phone one line under its pill. A row read before the names were kept
  has only the alias and says so ("Substation alias S0662"). Another
  utility's substation is the one name it publishes.
- The published record on the panel is in ComEd's own words and order:
  Feeder, Feeder Alias, Estimated Net Generation Capacity, Estimated Net
  Load Capacity, Estimated Hosting Capacity, both ways (map colour), Feeder
  DER in Queue, Battery Profile exists?, Substation, Substation Alias,
  Queue Report Refresh Date. The internal join id is not shown.
- Where ComEd draws more than one circuit over a point, the others are
  named with their own figures ("The other, as ComEd publishes it: F573 ·
  alias F3561 · TDC457 · Net load 610 kW · net generation 0 kW · 11,610 kW
  in queue"). It said only "2 circuits".
- A card ComEd's own record was laid on by a live check keeps that standing
  through a redraw. It was called "not a direct feed" the second time it
  was drawn.

### Extended to the others

`api/_lib/listing-circuit.js LOAD_SIZED` is now every utility the registry
reads a load side from: 25 of them. `tests/listing-circuit.test.js` holds
the list to the registry's verified entries with `publishes.load`, so a
utility wired tomorrow fails there until somebody has read what its load
side is.

| | Utilities | What its battery figure is now |
|---|---|---|
| Illinois | ComEd, Ameren Illinois | The load side as published |
| New Jersey | PSE&G, JCP&L, ACE, Rockland | The load side; JCP&L's is a band ("Less than 100 kW AC"), so the low end, with the band kept on the row |
| DC, Maryland, Delaware, Pennsylvania | Pepco, Delmarva, BGE, PECO | The load side; BGE's cell is a range: its low end, the range kept. A restriction on new DER (ACE, Delmarva, BGE) is said on the generation side, never as the size |
| Ohio, Michigan, Indiana | Ohio Edison, CEI, Toledo Edison, AEP Ohio, Duke Ohio, AES Ohio, I&M, DTE | The load side. FirstEnergy Ohio publishes it on a map of its own, with a queue of load: see below |
| California | PG&E, SCE, SDG&E, LADWP | The load side. SDG&E is read live and still never stored |
| Connecticut, Massachusetts | Eversource CT, United Illuminating, Eversource MA | The load side |

Rules that came with it:

- **A queue comes off the side it waits on.** The queue a utility
  publishes with a hosting figure is generation waiting to connect: never
  off the load side. A queue of *load* (FirstEnergy Ohio's) comes off the
  load side where that utility's rule subtracts a queue, and rides beside
  it where the rule shows one beside (Duke Ohio, United Illuminating).
- **Only from a reading that carries the load side whole** (`LOAD_WHOLE`:
  JCP&L, BGE, Duke Ohio, UI, the three FirstEnergy Ohio companies). Their
  load side is a range or has its own queue, and a reading stored before
  this day holds neither. Such a row keeps the figure it had, says "Load
  side not read yet" (`circuit.loadPending`), and is read again. Every
  other utility's stored reading already holds its load side whole and
  switches the day this is deployed, with no re-read.
- **FirstEnergy Ohio's load side is on a map of its own** (`LOAD_APART`).
  Its battery, generation and load maps each name their own feeder for a
  cell, so the listing pass asks the door its load question as well, and
  where the maps name different feeders the row stands on the load map's
  circuit, with the battery map's circuit and figure beside it.
- **"Net" is ComEd's word.** Another utility's card says "load capacity"
  and "generation capacity".
- **The phone app reads a listing from its own utility when it opens**
  (`readUtility`, merged from `main` the same day). It keeps what the
  server sends for each side (`fields.published`) and tells its ledger
  which side the figure is (`basis`), as a row from the list does, so an
  Indiana Michigan Power listing reads "900 kW of load capacity", says what
  the generation side has, and carries the storage verdict
  (`scripts/test-sitefinder-app.js`).
- **The line above the list says the answer for an address looked up
  through the door.** Albany is west of the page's rough ComEd box, so its
  card waits on the server ("The serving utility is read on the card").
  Once the utility has answered, the line reads what it publishes ("2,810 kW
  of net load capacity on H321") and why. The list's own redraw writes it
  whenever the address looked up is the only site in the list
  (`lookupAnswered`), so it no longer depends on which lands first, the
  utility's answer or the search's redraw: it was written only when the
  utility answered inside 40 ms, which a real lookup never does, and read
  "1 site" otherwise. A list of other sites keeps its own headline. The
  browser test holds the utility's answer back until the page shows the
  wait (`scripts/test-sitefinder-ui.js`).

**Could not be extended**, because the utility publishes no load side:
Potomac Edison, SMECO, Dominion, Consumers, Duke Energy Carolinas, Duke
Energy Progress, National Grid Massachusetts, Rhode Island Energy. Each
keeps the figure it publishes and its card says "Generation side only".
Utilities not on `BULK` (Ameren among them) are sized by the same rule when
a card is opened; nothing was added to `BULK`.

### Never a no-go from hosting capacity alone

Nothing a published figure says is a stop any more. A circuit that reads as
having nothing left is **Under review**, in amber, with what was read, whose
figure it is, what to ask, and a link to the utility's own map.

| What the card reads | Was | Now |
|---|---|---|
| Nothing published on either side | "No capacity", red; "Not this one — no capacity left on this circuit" | "Verify with ComEd"; "Under review — ComEd publishes 0 kW of net load capacity on D1"; pin "Verify" |
| Generation, no load (W109) | "No load capacity", a stop; "Not for a battery — no load capacity on W109, so it cannot charge" | "No load capacity on W109 · 232 kW net generation capacity", amber; "Under review — ComEd publishes 0 kW of net load capacity on W109"; pin "Gen 232 kW" |
| The utility's queue takes what it publishes | "No capacity" | "Under review — Ohio Edison's queue takes what it publishes on A1", with the queue as the utility publishes it (610 kW), not the part the ledger took off |
| Our own claims hold the circuit | "No capacity" | "Circuit taken", pin "Claimed". This one is our own fact, so there is nothing to verify with the utility |
| More claimed than the circuit has | "No capacity" | "Oversubscribed", pin "Over" |

- One function answers for all of it: `capStop(r)` on the page and the
  phone. The card's verdict (`decision`) no longer has a blocker to give;
  the pill is never `blocked`; a pin is never struck out. The ledger's
  `closed` status says why (`why`: `none`, `queue` or `claims`) and its
  label is "0 kW published", "Taken by the queue" or "Circuit taken".
- **Verify on ComEd map** opens ComEd's own hosting capacity map in a new
  tab. ComEd's app takes no centre in its address, so it opens the map, not
  the site on it. Another utility's card links that utility's own map where
  the registry has one.
- The hold dialog says why there is nothing to hold, in the same words.

### The storage verdict

One line on the card, the phone and the Capacity Finder's panel says which
battery the two sides describe (`storageVerdict`). Only on a card whose
figure is the load side:

| Load | Generation | It says |
|---|---|---|
| above 0 | above 0 | "Export-capable battery: up to 357 kW", the smaller side; and, where load is larger, "A battery that does not export, or limits its export, can be sized up to the 2,160 kW of load capacity." Green |
| above 0 | 0, or taken by the queue | "Non-export or limited-export battery behind the meter: up to 790 kW … Export needs a ComEd study." Amber |
| above 0 | not published | "Battery up to N kW of load capacity"; what it may export is the utility's answer. Amber |
| 0 | any | "Needs ComEd pre-application and manual verification … a published figure alone never rules a site out." Amber |

It computes no size. **The sizer's figure is the net load capacity** ("Use
net load"); the task's "size to min(load, gen)" for an export-capable
battery is said in the line, as the figure an exporting battery is held to,
and is not what the card sizes on. Both figures are on the card, so the
person choosing between an exporting and a non-exporting battery has each.

### The score card

The score is the server's (`api/site-score.js`), and it is fed the circuit
the ledger holds. For F575 it was fed 0 kW and answered 3. It is now fed
790 kW known, 0 in queue, 790 sellable, and answers a 790 kW / 3,160 kWh
battery with the circuit as the binding limit. `scripts/test-sitefinder-ui.js`
runs the real engine on what the page sends for that site.

### The study and the three gates

`feasibility.js` (`VERSION` 4) and `bess-qualification.js` (`VERSION` 2,
main's #483 of 2026-12-27) both said No-Go on a capacity READ under the
floor. That rule is gone:

- The study's battery, compute and combined cases answer `verify`: "Under
  review: verify with the utility", with what the map shows, that it is an
  estimate, and what clears it. The deck draws it in amber.
- The battery-only study and the tracker board answer "Active / Screening":
  the site stays in intake, and its first next step is the verification.
- The capacity check is Conditional, never Fail. Judged on the load side
  where the Site Finder sizes on it, with the generation side said beside.
- A No-Go is the lot's alone: a parcel read whole that fits no enclosure.

F575 through the gates is a Conditional Go on 790 kW of load capacity.

### The national door says both sides

`grid-verdict.js` judges a battery on the both-ways figure less the queue,
as before, and its four answers are unchanged. Where that figure is too
small for the unit and the load side is larger, the sentence now says so:
"ComEd publishes 790 kW of load capacity and 0 kW of generation capacity on
this circuit: a battery that does not export, or limits its export, could
charge at up to 790 kW; export needs the utility's study." The door's answer
carries `loadKw`, `genKw` and `nonExportKw`. Omega Prime's Circuit step, Site
Map's Grid Check, Site Plan's layer and the portfolio screen draw that
sentence; none of them moved a state. Whether the door should judge a
battery on the load side too is the owner's decision and is not made here.
*(Made the same day: "Yes, use net load". The tenth pass replaces this
section: the door judges a battery on the load side, and this sentence is
now only what an export or a load question, or a circuit with no load side,
can still read.)*

### Grid Atlas

Grid Atlas is a tab inside the Site Finder and reads the same door. At a pin
on F575 its panel read "ComEd: 0 kW storage, 790 kW load" (the generation
side was left out whenever it equalled the storage figure), and its battery
checklist marked the hosting row a risk with "The utility publishes no
remaining capacity here". Now (`grid-atlas.html hcSummary`, `hcBothWays`,
`hcBlock`; `grid-atlas-dd.js ckHosting`):

- the words name each side, the load side first: "ComEd: 790 kW load, 0 kW
  generation on F575". A storage figure is added only where it is a figure
  of its own, not the smaller of the two sides;
- the rows read *Load hosting · charging*, *Generation hosting ·
  discharging* and, where the storage figure is the smaller of the two,
  *Storage, both ways · the smaller of the two sides*;
- where the load side is the larger, one line says a battery that does not
  export, or limits its export, could charge at up to the load side, and
  that exporting needs the utility's study;
- the checklist's hosting row is a **risk only when nothing is published on
  either side**. Capacity on one side is *conditional* and says which side
  and what the other takes.

The figure the checklist judges (`kw`) is still the smaller side; the two
sides ride beside it. `scripts/tests/tgridatlashosting.js` 5c runs ComEd's
F575 record through the registry's own reader and the real door.

### Omega Prime, Grid Check, Site Plan and the proposal

These four read the national door, and each printed ComEd's Substation
Alias as the substation (a proposal's site line read "L5131 (queue report
F1978) · substation S0711"; "queue report" was our own word for ComEd's
Feeder Alias). The door's circuit already carried the names (`alias`,
`substationName`, `batteryProfile`, from `readComEd`); nothing printed
them. ONE rule now, in the client they all share
(`omega-grid-verdict.js names(c, utilityKey)`; `api/customer-quote.js`
requires that file, as it does `omega-prime-project.js`):

- ComEd: "F575 (alias F3563)" and "substation TDC457 (alias S0589)", with
  a *Battery profile exists?* row in Omega Prime and Grid Check;
- a ComEd circuit read before the names were carried (a project's
  `prime.hosting.circuit` or `grid.circuit`): "substation alias S0711",
  and its "queue report F1978" reads "alias F1978", with no re-read;
- every other utility prints as it did, and its records are byte for byte
  what they were: the three names are kept on a project only where the
  door gives them (`keepNames`).

The pages still name no utility of their own (`tgridverdict.js` and
`tomegaprime.js` hold that); the rule and the one utility it is about live
in the client. The door's judgement is untouched. Held by
`scripts/tests/tgridverdict.js` (the rule case by case, and the Grid Check
panel on ComEd's real record), `tgridlayer.js` (Site Plan's line),
`scripts/test-customer-quote.js` (F575 on a proposal) and the two Chromium
checks (`render-grid-panel.js`, `render-omega-prime.js`).

### The Capacity Finder

`comed-capacity.html`: the point panel and the deal header use ComEd's own
labels, name the substation and its alias, lead with the net load capacity,
carry the storage verdict and size on the load side. Its scans, reports and
CSVs are unchanged: a scan still ranks on the field its *Battery* option
names (`BESS_HC`), and the "Substation" column there is still the alias.

### Saved sites and exports

A starred site keeps `loadCapacityKw`, `generationCapacityKw`,
`hostingCapacityKw` and `capacityBasis` (`load`, `generation` or `both`),
and the utility's record when it has no ComEd one. The CSV exports gain
`feeder_alias`, `substation_name`, `substation_alias`, `battery_profile`,
`load_capacity_kw`, `generation_capacity_kw`, `both_ways_kw`,
`published_queue_kw` and `capacity_basis`. The older `Substation` column
still holds what it always held (ComEd's alias), so a sheet joined on it
keeps working.

### What this pass did not do

- Nothing is deployed. Production shows the old card until this is
  reviewed and released.
- No utility was added to `BULK`, SDG&E is still never stored, and the
  registry's and the readings' versions are as they were.
- The shaded layer follows the sizing (in storage mode it shades on net
  load). No Load / Generation / Both toggle was added: Settings › Circuit
  product already picks the side, and Solar and Large load are unchanged.
- ComEd's "Pop-Up Definitions" PDF was not downloaded. The mapping comes
  from the map's own popup and renderer configuration.
- ComEd's map shows two circuits at the Chicago Heights address. F575 is
  the one in the owner's screenshot; which the second is was not read (the
  address was not sent to a geocoder). The test's second circuit is F573
  of the same substation, as ComEd publishes it.

Held by `tests/comed-service.test.js`, `tests/circuit-attribution.test.js`,
`tests/listing-circuit.test.js`, `scripts/tests/tcomedsides.js`,
`scripts/tests/tsitefinderside.js` (every row swept for the old words),
`scripts/tests/thostingsources.js`, `scripts/tests/tfeasibility.js`,
`scripts/tests/tbessqualification.js`, `scripts/tests/tsitetracker.js`,
`scripts/tests/tstar.js`, and in Chromium by the F575 walk in
`scripts/test-sitefinder-ui.js` and `scripts/test-sitefinder-app.js`.

## Tenth pass (2026-12-29): the national door judges a battery on the load side

Thomas, asked whether Omega Prime, Grid Check and the portfolio screen
should judge a battery on net load as the Site Finder does: **"Yes, use net
load"**.

The ninth pass left two rules standing side by side: the Site Finder sized
a battery on the load side, and the national door (Omega Prime's Circuit
step, Site Map's Grid Check, Site Plan's layer, Grid Atlas's pin, the
portfolio screen) still judged it on the both-ways figure less the queue.
F575 was a Conditional Go on 790 kW in one tool and "Needs a study" on 0 kW
in the next. There is one rule now.

### The rule

- **Who is judged on the load side.** `listing-circuit.js LOAD_SIZED`, the
  list the ninth pass made (every verified utility the registry reads a
  load side from). The door reads the same list (`loadSized`); nothing is
  said twice. A storage question at a circuit that carries a load side is
  judged there. A load or an export question, a circuit with no load side,
  and the eight utilities that publish generation only are judged as they
  always were.
- **What the room is.** The load side as its utility publishes it
  (`hosting-sources.js sidesOf`): the figure, a range at its low end, and a
  queue of LOAD by that utility's own rule (subtracted, already netted, or
  shown beside the figure). The DER queue is generation waiting to connect
  and is not taken off the load side. ComEd's H321 is 2,810 kW of room; it
  was 0.
- **The generation side is said after the judgement, never as it.** What is
  published, its queue by its own rule, a restriction on new DER, and what
  that leaves to send back (`grid-verdict.js genSide`). The verdict's
  circuit carries `export`: `none`, `limited` (less than the unit), `full`,
  `open` (room, and no fitting unit to hold it against) or `unknown` (no
  generation figure; `genUnanswered` where the side is published and its
  map did not answer this time).
- **A fit with a condition.** Where the unit fits the load side and could
  not export at its full size, the verdict is still "Fits" and carries
  `caution`. Omega Prime draws it amber (`verdict warn`), Grid Check amber
  (`#D97706`), Grid Atlas amber. It is never green and never a stop.
- **The states and thresholds did not move.** Fits · Fits only smaller ·
  Needs a study, on 250 kW as the smallest unit offered and a 10% margin as
  thin. "Needs a study" keeps its colour: under this rule it is the load
  side that is short.
- **Two circuits at one address.** The circuit judged is the nearest with a
  published figure, as before. Between circuits the same distance away (to
  10 m; ComEd lists every feeder at an address) it is the one with the most
  room on the load side, as `circuit-attribution.js pick` chooses for a
  listing. An export question keeps the registry's own order.

The engine is `grid-verdict-v2`. `circuits[]` in the door's answer are
unchanged, so nothing in `hosting_cache/` is stale and the registry's
version did not move.

### What each reader says now

| | before | now |
|---|---|---|
| F575, 250 kW unit (790 kW load, 0 kW generation, nothing queued) | Needs a study: "about 0 kW of room" | Fits, amber: "about 790 kW of room on the load side, which a battery is sized on … The generation side has no room (0 kW published, none queued): a battery here does not export, or limits its export, and sending power back to the grid needs the utility's study." |
| F575, 2.5 MW unit | Needs a study | Fits only smaller: "a unit up to about 790 kW would", and the same sentence on the generation side |
| H321, 2.5 MW unit (2,810 kW load, 0 kW generation, 34 kW queued) | Needs a study | Fits, amber, 302 kW to spare; "The generation side has no room (0 kW published, less 34 kW already queued)" |
| a circuit with 16,100 kW of load and 15,620 kW of generation less 4,895 kW queued | Fits on 10,725 kW | Fits on 16,100 kW; "The generation side has about 10,725 kW of room …, so the unit could also export at its full size." |

- **Omega Prime** (`omega-prime.html`): the large figure is headed *Load
  capacity*; the rows read the utility's published figure "(the load side,
  which a battery is sized on)", a queue of load where there is one, *Room
  left*, *Headroom*, then *Generation side (export) published*, *Queued DER
  on the feeder*, *Restriction on new DER* where one binds, *Room to
  export*.
- **Grid Check** (`omega-grid-panel.js`): *Published load capacity*, then
  the heading *Generation side · export* with the same four rows. "Where
  this came from" says "Queue: a battery is judged on the load side, and
  nothing is taken off it. The DER queued is generation waiting to connect,
  listed with the generation side."
- **Site Plan** (`omega-editor-v2-grid.js`): "Circuit F0297 · 16,100 kW of
  load capacity published, which a battery is sized on · 16,100 kW of room
  on the load side · generation side: 15,620 kW published, 4,895 kW queued,
  10,725 kW of room to export".
- **Omega Maximus's analysis** (`omega-editor-v2-analyze.js`) prints the
  verdict the project keeps: a fit with a condition is "Fits." and the
  server's sentence, never the one word.
- **Grid Atlas** (`grid-atlas.html`, `grid-atlas-dd.js`): the pin's words
  end "; a battery is sized on the load side, 790 kW", a row *A battery is
  sized on · the load side*, and the battery checklist's hosting row reads
  "A battery is sized on the load side: about 790 kW of room at this point.
  The generation side has no room …". The checklist's figure is the room
  the door judged, never the smaller side's zero.
- **The portfolio** (`grid-screen.js`, `assess.js`,
  `omega-portfolio-assess.js`) and **the feasibility study**
  (`feasibility.js`): both ask the door about a LOAD, so the door's answer
  carries `battery` (how a battery is sized at the circuit answered) by
  what that question read; see *What a load question reads of a battery*
  below. The screen keeps it; the card reads "… · battery sized on the load
  side: 790 kW, nothing to send back"; the flag reads "A battery here is
  sized on the load side. The circuit's generation side has no room (F575),
  below the 600 kW sized here: a battery that size does not export, or
  limits its export, unless the utility's study allows more." It used to
  call the smaller side "the circuit's published storage hosting figure (0
  kW)". The study takes what is left on the generation side from the same
  block (after its own queue; a load answer's queue is a queue of load).
- **The battery study's first gate** (`bess-qualification.js queueWords`):
  "790 kW of load capacity · 0 kW of generation capacity · circuit F575
  (alias F3563) · TDC457 (alias S0589) · DER queue 0 kW". The queue used to
  be read off the load question, so ComEd's F573 said "queue not published"
  with 11,610 kW in ComEd's queue. A queue the question did not read is
  "DER queue not read"; a queue of load is said beside it where a utility
  publishes one.
- **The diligence line** (`portfolio/diligence.js`): "ComEd hosting map: 790
  kW of load hosting, 0 kW of generation hosting on F575 (alias F3563),
  substation TDC457 (alias S0589); a battery is sized on the load side: 790
  kW". The pipeline's own copy of the screen (`cleanScreen`) dropped both
  the names and the battery's sizing, so the line printed ComEd's Substation
  Alias as the substation. A screen it kept before says "substation alias
  S0589".
- **The land desk** (`scripts/_lib/land-power.js`): the figure written on a
  parcel's row is the battery's, on the load side (`hostingKw`,
  `hostingSide: 'load'`), and the screen reads "published 790 kW on the load
  side covers 500 kW". It was the smaller of the two sides, so a ComEd
  parcel whose generation side is full read "published 0 kW" and ranked
  last. The note names the circuit and the substation both ways and says
  what is left to send back. A parcel already checked keeps its figure until
  the power check is run on it again (`--recheck`, or by its id).

### What a load question reads of a battery

The registry ties each layer to the questions it answers (`for:`), and a
question reads only its own layers. A battery question reads both of a
battery's sides. A load question does not always, so what its answer may
say of a battery is ONE rule, `hosting-sources.js batteryReads(spec, mode)`
(by the map that answered: a fallback's layers are not always its
primary's), asked through `listing-circuit.js questionReads(key, mode,
spec)`:

| A load question reads | Utilities | The `battery` block |
|---|---|---|
| Both sides (one service for every question) | ComEd, PECO, PG&E, SCE, SDG&E, LADWP, Eversource CT and MA (navigator) | Whole. PECO publishes no generation side: that is "not published". |
| The load side; the generation side is on layers of its own | Ameren Illinois, PSE&G, JCP&L, Atlantic City Electric, Pepco, Delmarva, BGE, AEP Ohio, Duke Energy Ohio, AES Ohio, Indiana Michigan Power, DTE, Eversource's legacy maps | The load side, and `genNotAsked`: "the generation side is not read at the screen". Never "not published", never "did not answer". The restriction on new DER (ACE, Pepco, Delmarva) is on those layers too and is not read. |
| The load map, which is what a battery is sized on there | FirstEnergy Ohio (`LOAD_APART`) | The load side, and `genNotAsked`. A battery question reads its battery map instead (below). |
| A load map a battery question does not read | Rockland (EV headroom), United Illuminating (EV map) | None. A battery question reads their charge and discharge maps; the load answer is never called a battery's load side, and those sites read as they did. |

`scripts/tests/thostingsources.js` holds the three lists against the
registry, so a layer that moves is seen. The assessment's reading of a
screen taken BEFORE the block (both sides on the record, no block) follows
the same rule by the record's own utility key, and a record that names no
utility is not guessed at.

### One rule, held in four readers

`scripts/tests/tcomedsides.js` runs seven ComEd records through the map's
reader, the listing pass, ComEd through the utility lookup, and now the
real door: the room the door judges a battery on is the figure the Site
Finder sizes the row on, the door's `battery` block is the same figure, and
what is left on the generation side is the row's. The engine's `loadSide`
and `genSide` are held to the listing reader's arithmetic on nine pairs of
sides (a subtracted queue, a netted one, one shown beside, a range, a
restriction that binds and one that does not, no generation side at all).

### Decisions in this pass that are the owner's to overrule

- **A restricted circuit.** Atlantic City Electric, Pepco and Delmarva
  restrict new DER on some circuits ("restricted to 50 kW of new DER"). The
  restriction used to cap the battery's figure at the door (Glassboro's
  NJ0748 read 50 kW). It is now a condition on export: the battery is
  judged on 5,860 kW of load, in amber, and the sentence ends "The
  restriction is the utility's on new DER on this circuit: ask it whether
  it also holds a battery that does not export." Whether those utilities
  hold a non-exporting battery to the restriction is theirs to say. If the
  owner would rather a restricted circuit stay capped at the restriction,
  that is a change to the engine's load-side rule (`grid-verdict.js`), not
  to the registry.
- **"Needs a study" is still red** in Omega Prime and Grid Check. It is not
  a no-go word, and under this rule it is only reached where the load side
  itself is short; the Site Finder's "never a no-go from hosting capacity
  alone" rule (ninth pass) is unchanged.

### What this pass did not do

- **FirstEnergy Ohio** (Ohio Edison, CEI, Toledo Edison) publishes its load
  side on a map of its own (`LOAD_APART`). The door's battery answer reads
  only FirstEnergy's battery map, so Omega Prime, Grid Check and Grid Atlas
  still judge a battery there on that figure. The Site Finder asks the load
  map beside it, and the portfolio screen and the feasibility study, which
  ask about a load, read the load map: so at FirstEnergy Ohio those three
  say the load map's figure and the door's battery answer says the battery
  map's. Reading two maps in one door answer is a change to the registry's
  reader and was not made.
- **The portfolio screen does not read the generation side everywhere.** It
  asks the door one question, about a load. At the utilities whose
  generation side is on layers of its own (the table above) the card says
  the generation side is not read at the screen; the restriction on new DER
  at Atlantic City Electric, Pepco and Delmarva is on those layers too. A
  second, battery question from the screen would read them: it doubles the
  hosting reads of every screened site and was not added. Omega Prime, Grid
  Check and Grid Atlas at the site ask the battery question.
- **Records already judged keep their verdict.** A project's `grid.verdict`
  written under `grid-verdict-v1` reads as it did until its circuit is
  checked again ("Check again" in Prime and Grid Check). A proposal already
  saved keeps its site line.
- **Sites already screened are not screened again.** A screen taken before
  has both sides and no `battery` block: the assessment sizes on the load
  side and takes the generation side AS PUBLISHED for what may be sent back
  (its queue is not on that record; the card says "the generation side as
  published"), only at a utility whose load answer is the battery's (ComEd,
  PG&E, SCE, SDG&E, LADWP, Eversource's navigator), by the record's own
  utility key. Those assessments read as stale and are run again from what
  is on file; no site is sent back to the door and nothing metered is
  spent. Every other screened site reads as it did until it is screened
  again.
- **`/api/grid-verdict`** judges what it is handed. A caller that does not
  hand it the two sides is judged as before.
- The ComEd Capacity Finder's scans, `BULK`, SDG&E never stored, and the
  registry's, the readings' and the assessment's versions are as they were.
  Nothing is deployed.

Held by `scripts/tests/tgridverdict.js` (the engine's cases and Grid
Check's rows), `thostingsources.js` (the door: ComEd, Atlantic City
Electric, Delmarva, two circuits at one address, a generation map that did
not answer; a LOAD question at ComEd, Atlantic City Electric, Rockland,
United Illuminating, FirstEnergy Ohio and Eversource's legacy maps, and the
layer rule itself), `tcomedsides.js`, `tgridlayer.js`,
`tgridatlashosting.js`, `tgridscreen.js`, `tassess.js`, `tfeasibility.js`,
`tbessqualification.js` (the queue beside the figure), `tdiligence.js` (D26:
the line, held to `names()`), `tlandpower.js` (ComEd's records through the
real door onto the row), and in Chromium by
`scripts/render-grid-panel.js` and `scripts/render-omega-prime.js` (H321:
Fits, in amber, with the record it writes).

## Eleventh pass (2027-01-01): New Jersey, as complete as ComEd

Thomas: "I need to make sure that the sitefinder tool works as good in the
state of new jersey as it does for ComEd ... for feasibility etc". Read live at
Edison (PSE&G), Eatontown (JCP&L), Egg Harbor (Atlantic City Electric), Upper
Saddle River (Rockland Electric), Vineland and Newark.

**What was wrong, and what it says now**

- **The studies had no generation side.** They ask the door about a LOAD, and
  in New Jersey that question does not read the generation map, so every study
  said the generation side was not read. Where a load question cannot answer
  for a battery (`listing-circuit.js asksBattery`) the door is asked about the
  battery too, at the same point, and `withBattery` lays the two together. A
  second answer that fails leaves the first standing. ComEd and PECO answer
  both in one question and are asked once, as before.
- **Rockland's battery was sized on the EV headroom.** Its load question reads
  the headroom a building could add; its charging side is a layer of its own.
  The battery is now judged on the charging side, compute on the headroom.
- **One point stood for the whole lot.** PSE&G and JCP&L publish service
  points, not feeders: at one Edison lot the nearest point reads 0 kW while
  another 160 ft off the lot line reads 650 kW. `api/_lib/lot-capacity.js`
  (pure) reads what the same map publishes on the lot and within 500 ft, and
  the study says it beside the one figure. Nothing is added up, the figure the
  battery is judged on does not move, and `NEAR_FT` is this screen's own
  distance, not a utility's rule.
- **An unnamed point was printed as a circuit.** "Circuit nearest service
  point" is now "No circuit is named on the utility's map", and a card says "on
  the nearest service point".
- **The shaded map was the generation side** while the card sized a battery on
  the load side. `GET /api/hosting-layer?side=load` draws the load side where a
  battery is the question; the legend says which side is drawn.
- **A card outside Illinois read no lot.** The page asked a worker whose
  registry is Illinois counties. `S.parcelDoor` asks `/api/parcel` (public
  layers only, never the metered source) and the state's tax list gives the
  address, town, class and year. New Jersey's public layer withholds the
  owner's name, and the card says who has it. The class names are the usual
  MOD-IV ones and were not checked against the state's own table.
- **The price was Illinois's.** A New Jersey site was given the Illinois
  battery rebate and ComEd's VPP rate. `/api/price-site` now takes the site's
  state and utility: rebates on file for that state, the PJM capacity price
  where the market is PJM, and no VPP figure where none is on file. A site
  whose state is not known still gets the old basis.

**What New Jersey does not have that ComEd does**, and the tool says so: PSE&G
and JCP&L publish no circuit name, and no utility there publishes whether a
battery profile exists. New Jersey's storage incentive (the Garden State
program) was not in the value stack in this pass; it is now, judged site by
site (`docs/STATE-STORAGE-INCENTIVES.md`).

`tests/hosting-layer.test.js`, `tests/listing-circuit.test.js`,
`tests/sitefinder-server.test.js`, `scripts/tests/tfeasibility.js`,
`tfeasibilityrun.js`, `tparcel.js`, `tbessqualification.js` and the New Jersey
card in `scripts/test-sitefinder-ui.js` hold it.

## Twelfth pass (2027-01-02): a New Jersey address through the whole run

Thomas: "I want you to do a full audit and sweep on New Jersey ... the ability
to take an address from Jersey and do the entire report run". Real addresses in
the four utilities' territories were put through the size reading, both
studies, the 10% drawing and the owner deck, live.

**What was wrong, and what it does now**

- **Every study said "no gas pipeline is mapped within 15.5 mi".** One of the
  map servers asked holds Switzerland alone and answered every American address
  with a well-formed nothing. `api/_lib/osm.js SERVERS` is now the ONE list,
  whole-planet servers only. A server that gave up says so with a 200 and a
  remark (`gaveUp`), and an entirely empty map is not believed. Where
  OpenStreetMap shows no gas line the federal record is asked before "none".
- **No size was checked before a study outside Illinois.** `feasibility-run.js`
  now asks the Utilities desk's reader first. A size over what is published at
  the lot is refused, with the bigger figure near it said as a BIGGER OPTION;
  `--by` and `--note` record a person's decision. What could not be read is
  said at the top of the memo and stops nothing.
- **The study was judged at the address, not where the size stands.** PSE&G
  and JCP&L publish unnamed points, so the door is asked at the point itself.
- **Parcel numbers as New Jersey writes them were not understood**: "Block 12,
  Lot 3", "B 12 L 3 & 4", "12/3", ranges. `utility-scrub.js blockLots` reads
  them and leaves measurements alone.
- **A blank load read as "not published".** Atlantic City Electric can map the
  circuit and leave its load figure blank; the study, the gate and the screen
  now say that, with the generation it does publish and its queue.
- **A card could offer a battery the generation figure.** JCP&L's two sides are
  on layers of their own. Where the nearest point published generation alone,
  a card read 5,827 kW for a battery while the nearest load figure, about 950 ft
  away, was 0. The load question is asked beside it (`genAlone`), the card is
  sized on that, and says how far the figure is from the address. Readings
  already kept that way are asked again by the pass (`unsized`).
- **An older copy was read silently.** When a utility's current service does not
  answer and a stand-in does, the study says the figure is an older copy, to be
  read again.
- **The drawing was refused when the hazard map was busy.** It is now asked up
  to three times, with a pause. Lot labels follow the parcel's own numbers.

**What it still does not do**: the lot is the public layer's. Where an address
has no lot under it, the size reading uses none, and the study describes the
nearest one and says it may be a neighbour's: the county's Block and Lot
settles it (`--pins`). The underwriting
rates on file are Illinois's. Front of the meter in New Jersey is judged on the
lower of the two sides, as everywhere.

`scripts/tests/toverpass.js`, `tosmbackup.js`, `tfeasibility.js`,
`tfeasibilityrun.js`, `tutilityscrub.js`, `tsitepackage.js`,
`tsitefinderside.js` and `tests/listing-circuit.test.js` hold it.

**The other service on the lot** (found while checking a large plant's study
against PSE&G's own map). PSE&G publishes primary service points (layer 0) as
well as secondary ones, and a large customer's can sit on its lot at 26 kV with
12,000 kW of generation capacity and a blank `capacity_remaining`. The lot was
read on the load side alone, where a blank is rightly no figure, so the study
judged the battery on the 13 kV points and said the site had no room to send
power back. `lot-capacity.js` now reads the same view's generation side too
(`o.out` → `lot.out`): a point on the lot with more room than the study is
judged on, and no load figure, is said with its voltage, and the first condition
is "Find the service voltage first: the rate on the electric bill says it". The
size stays the published load figure; the other service is never turned into a
size. `hosting-layer.js` keeps an unnamed point's `kv`, and the Utilities desk
(`utility-scrub.js`) says ANOTHER SERVICE ON THE LOT and lists the service
voltage as missing. Held by `tfeasibility.js`, `tfeasibilityrun.js`,
`tutilityscrub.js` and `tests/hosting-layer.test.js`.

## Terms

PHI publishes these services publicly with no stated terms on the services
themselves; values are not guaranteed. (PECO was listed here beside PHI
until the third pass: its map opens on terms like BGE's, and its entry is
now `terms: 'review'`; see the third pass.) **BGE's does state terms**
(corrected on the second pass): its map opens on Terms of Use saying "You
will not reproduce or use in any other medium, distribute, or otherwise use
the tool or its information for any purpose other than the identification of
potential sites for the interconnection of Distributed Energy Resources", so
BGE is `terms: 'review'` and is not to be wired without BGE's permission or
legal sign-off. (It was wired on 2026-12-10 on the owner's decision, with
PECO and Dominion; the sign-off is still owed. Fifth pass.)

What each second-pass utility says about its map, as read on 2026-12-09
(none was found to state a rule on automated reads of the map itself):

| Utility | Its own words | Registry |
|---|---|---|
| PSE&G | "for informational purposes only", not to be relied on solely, updated quarterly | `public` |
| FirstEnergy Ohio | "for information and guidance only"; "This map should not be used for other purposes" | `review` |
| AEP (Ohio, I&M) | "for preliminary review purposes only"; aep.com/terms was not found to name automated reads | `review` |
| Duke Energy | informational only, "© Duke Energy Corporation. All Rights Reserved." on the map; duke-energy.com's Terms of Use forbid robots on that site and republishing its content, and are not posted on the map | `review` |
| AES Ohio | "for preliminary screening purposes only"; website terms not read | `review` |
| Consumers Energy | none on the map; website terms not read | `review` |
| DTE Electric | "general informational purposes only", not a definitive representation; website terms not read | `review` |
| Dominion | a legal disclaimer on its tool, read on the third pass: authorized users only, and no disclosure, copying, publication or distribution of its results; the EV map is for EV requests only | `review`; wired 2026-12-10 on the owner's decision (fifth pass) |

The door reads one point per question, attributed and linked to the utility's
own map, never a bulk read. Legal sign-off on each `termsNote` is still
needed before relying on them commercially.

## Checked again (2026-12-31): AEP's map is closed, Delmarva's main layer is on the stand-in

- **AEP Ohio and Indiana Michigan Power (Michigan)**: `PROD_MI_HC_GRID` now answers
  `499 Token Required`. On 2026-12-11 AEP moved its own web maps to a shared service
  (`PROD_HC_GRID_PUBLIC`) that answers its dashboard and refuses any other reader
  (403). That is AEP's access control, so it is not worked around: the door says the
  map did not respond, new sites there get no figure, and a figure already read stays
  as it was. It needs AEP's permission or a new public service.
- **Delmarva**: layer 2 (`DPL`) of `PHI_Hosting_Capacity10_2_2026` was overwritten on
  2026-12-30 with a load table (no `Allowable_PV_kW`). Four Delaware and Maryland
  points still read whole through the door; where only the lateral layer answers, the
  reading is partial and is not kept.
- Every other wired PJM utility answered at its own test point.

## The maps, drawn (2026-12-10)

Tommy, from the Site Finder on a phone, outside Illinois: "The hosting capacity
maps for the other states and utilities that are not ComEd are not showing up
and not translating over ... identify the utilities in pjm and then copy the
same strategy we did with ComEd to get the hosting capacity maps from them and
map them into our system".

The two passes above gave every listing its own utility's reading. What was
still ComEd-only was the PICTURE: the Site Finder's "Hosting capacity" layer
drew ComEd's circuits through `/comed-proxy` and nothing anywhere else, so a
map of Ohio or Maryland was pins on a bare street map.

- `api/_lib/hosting-layer.js` (pure) and `GET /api/hosting-layer?s=&w=&n=&e=&z=`
  answer a map view with the shapes each wired utility publishes there (line
  sections, grid cells, service points) and the kW the registry's own reader
  takes from each. No service, field or unit is named outside
  `hosting-sources.js`.
- `omega-hosting-layers.js` draws them under the pins on ComEd's three colour
  bands, from the same checkbox, and the legend names whose map is drawn and
  whose did not answer. It names no utility and computes nothing.
- A utility is drawn only when it is `verified`, an ArcGIS source, cacheable
  and on `listing-circuit.js BULK`. ComEd keeps its own layer.
- What is drawn is the generation side as published (a band or a cell's range
  at its low end; the queue taken off only where the registry subtracts it).
  Joins are not applied to the picture: a PHI restriction, a load or a storage
  figure reach a site through its card, which the national door judges. The
  legend says so.
- Zoom 12 and closer, as ComEd's layer; a feeder is cut to the view; more than
  1,500 shapes in a layer is said ("zoom in"), never hidden. A dated service
  that was renamed is found through the utility's own web map.

Live, 2026-12-10, one view each (about 5 × 8 km): Rockville 107 Pepco line
sections; Wilmington 136 Delmarva; New Brunswick 1,395 PSE&G service points
(the secondary layer said truncated); Columbus 259 AEP Ohio cells; Akron 184
FirstEnergy cells; Dayton 133 AES Ohio cells; Chicago and Westville, Indiana
ask nobody. `tests/hosting-layer.test.js`; `scripts/test-sitefinder-ui.js`
draws it in Chromium.

**Terms.** A map view is a wider read than one point. It is held to the BULK
allowlist the owner approved on 2026-12-09 and every `terms: 'review'` in the
registry still stands. BGE and PECO joined the picture on 2026-12-10 (fifth
pass: the grid that suits the view; PECO's as load); Dominion's lines are
named in the legend and not drawn.

### Which of these utilities are in PJM

The states above were added as "the PJM states", but several of their
utilities sit in another market. By PJM transmission zone:

| PJM zone | Distribution utilities | Map drawn |
|---|---|---|
| ComEd | ComEd | yes (its own layer) |
| AEP | AEP Ohio, I&M (Indiana and Michigan), Appalachian Power, Kentucky Power, Kingsport Power, Wheeling Power | AEP Ohio and I&M's Michigan side; AEP publishes nothing for the rest |
| ATSI | Ohio Edison, The Illuminating Company, Toledo Edison, Penn Power | the three Ohio companies; Penn Power publishes none |
| APS | West Penn Power, Potomac Edison, Mon Power | Potomac Edison in Maryland |
| Dayton | AES Ohio | yes |
| DEOK | Duke Energy Ohio, Duke Energy Kentucky | Ohio; Duke publishes none for Kentucky |
| PSEG, JCPL, AECO, RECO | PSE&G, JCP&L, Atlantic City Electric, Rockland Electric | all four |
| Pepco, DPL | Pepco, Delmarva Power | both |
| BGE | BGE | no: published as grid-block summaries under terms that bar other use |
| PECO | PECO | no: a load map in MVA bands, no generation figure |
| Dominion | Dominion Energy (Virginia, north-east North Carolina) | no: published as bands on state-wide lines |
| PPL, Duquesne, Met-Ed, Penelec, UGI | PPL Electric, Duquesne Light, Met-Ed, Penelec, UGI | no: none publishes a map |
| EKPC, OVEC | East Kentucky Power Cooperative's member co-ops; OVEC (generation only) | no: none found |

Not PJM, though in these states: **NIPSCO, Duke Energy Indiana, AES Indiana,
CenterPoint Indiana, Consumers Energy, DTE** (MISO); **Duke Energy Carolinas
and Progress** (their own balancing areas); **LG&E and KU** (their own); TVA.
Consumers, DTE and Duke's Carolinas maps are drawn all the same. A listing in
Westville, Indiana is NIPSCO's: it publishes no hosting capacity map, so the
card's "No published circuit" is the answer and there is nothing to draw.
