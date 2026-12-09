# Hosting capacity in Delaware, DC, Maryland and Pennsylvania (checked 2026-12-09)

The national door's PJM answers (`POST /api/hosting-capacity`), first pass:
which utility serves a point in these four states and what each publishes.
Primary sources only: PHI's, BGE's and PECO's own ArcGIS services (metadata,
then one point read at each test location), each utility's own pages, and the
national territory layer's own attributes. Every layer, field and figure below
was read on 2026-12-09. Ohio, Virginia and West Virginia are the second pass
(below) and are not in `STATES` yet.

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
Atlantic and 57 Delmarva rows (region spelled `Delmarva`). The registry reads
`PHI_Restrictions_Public` for ACE and Delmarva alike; moving both to the
newer service, with a resolve rule like the hosting service's, is a separate
change (it touches the ACE entry, which this pass leaves as it was).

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
Its West Virginia side is the second pass. Hagerstown and Thurmont, inside
its territory, are municipal utilities.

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

## Second pass: Ohio, Virginia, West Virginia

Not in `STATES`. Ohio's maps are public (HB 15), but the REST services
behind FirstEnergy's, AEP Ohio's and AES Ohio's viewers were not found;
FirstEnergy's ArcGIS org is already in the file (`FIRSTENERGY`). Dominion
publishes a hosting capacity map; Appalachian Power, Mon Power and Potomac
Edison (WV) need checking. The hosting scout (`.claude/agents/hosting-scout.md`)
is built for this.

## Terms

PHI, BGE and PECO publish these services publicly with no stated terms on the
services themselves; values are not guaranteed. The door reads one point per
question, attributed and linked to the utility's own map, never a bulk read.
Legal sign-off on each `termsNote` is still needed before relying on them
commercially.
