# Hosting capacity in the PJM states (checked 2026-12-09)

Two passes on the same day. The first (below) covers Delaware, DC, Maryland
and Pennsylvania; the second
([Second pass](#second-pass-2026-12-09-new-jerseys-pseg-phis-restrictions-and-eight-more-states))
re-wires PSE&G, moves PHI's restrictions, and adds Ohio, Virginia, West
Virginia, Indiana, Kentucky, Michigan, North Carolina and Tennessee, with a
dated table of every utility checked.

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
| BGE | 1167 | MD | candidate | grid-block summaries, not wired (below) |
| PECO | 14940 | PA | candidate | a load map in MVA bands, not wired (below) |
| Potomac Edison | 15263 | MD | **verified** | FirstEnergy's Maryland feeder grid: generation MW, queue, limiting factor |
| Delaware Electric Cooperative | 5070 | DE | none | a feeder tier map (no new connections / non-export / available), no figure |
| SMECO | 17637 | MD | candidate | solar hosting capacity by circuit section, MW bands, October 2024 data |
| Choptank Electric | 3503 | MD | candidate | substations closed to solar or Level 1 only (November 2026), no figure |
| PPL Electric | 14715 | PA | none | says it publishes no hosting capacity maps |
| Duquesne Light | 5487 | PA | none | application levels and fees only |
| Met-Ed, Penelec, Penn Power, West Penn | 12390, 14711, 14716, 20387 | PA | none | FirstEnergy publishes maps for NJ and MD only |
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

## BGE: published, not wired

BGE's services sit in the same PHI org:

- `BGE_HOSTING_CAPACITY_AGOL`, layers 37, 38, 39, 41 and 42, each "Estimated
  Hosting Capacity (kW)", last edited 2026-10-15. Each is a **grid of
  blocks**, from about 100 m (42) to about 1.6 km (39) a side, and each block
  carries the `Count_`, `Sum_`, `Min_` and `Max_` of
  `Hosting_Capacity_Remaining_kW` and `DER_Installed_and_approved_kW` over
  the line segments inside it. No feeder, substation or voltage is published.
  Baltimore (39.2904, −76.6122), 2026-12-09: block 4010113 (layer 37, 27
  segments) min 4,095 kW, max 8,976 kW; at every grain the max tops out at
  9,000 kW, which reads as a cap.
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

## PECO: published, not wired

- `PECO_Available_Distribution_Capacity_Map`: `0 Major_Quad…` (about
  2 × 1 km cells, shown below 1:35,000) and `1 Minor_Quad…` (about
  200 × 130 m), each with `NET_AVAILABLE_CAPACITY`. Last edited 2025-04-29.
  Philadelphia City Hall (39.9526, −75.1652): major quad 50-152E6 6.5,
  minor quad 152E6H7 3.9. The service names no unit and does not say
  whether the figure is load or generation.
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
| Dominion Energy (19876) | VA, NC | candidate | Solar capacity as bands on its lines; an EV-only load map | Glen Allen (37.6660, −77.5064): "Up to 8" and "Up to 24" MW at 19.92 kV. Not wired (below) |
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

### Dominion: found, not wired

Dominion's tool is a public REST service
(`services.arcgis.com/DmE6Z8jKWf8lv84J`), but generation is published as
**bands** ("Up to 1, 4, 8, 16, 20 or 24 MW") on 48 state-wide multipart line
features: a point read returns megabytes, names no feeder and gives no
figure, and a band is never read as one. Its EV capacity map has MW by line,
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

## Terms

PHI and PECO publish these services publicly with no stated terms on the
services themselves; values are not guaranteed. **BGE's does state terms**
(corrected on the second pass): its map opens on Terms of Use saying "You
will not reproduce or use in any other medium, distribute, or otherwise use
the tool or its information for any purpose other than the identification of
potential sites for the interconnection of Distributed Energy Resources", so
BGE is `terms: 'review'` and is not to be wired without BGE's permission or
legal sign-off.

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
| Dominion | a legal disclaimer on its tool, not read in this pass; the EV map is for EV requests only | `review`, not wired |

The door reads one point per question, attributed and linked to the utility's
own map, never a bulk read. Legal sign-off on each `termsNote` is still
needed before relying on them commercially.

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
registry still stands.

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
