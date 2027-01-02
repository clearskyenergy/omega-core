# Site intake: from a new row to a complete package

How a battery site that the team adds to the intake tracker becomes a complete, checked package, and who does each step. Written 2026-12-30, after a site was sized on its own small line while one five times bigger ran a short way off its lot and nobody was told.

## The rule

**The size comes first.** No study, drawing, underwriting or deck states a battery size for a ComEd site until `scripts/site-size-check.js` says CLEAR.

- The size is the largest net load capacity of any line that covers any part of the LOT (the county's outline, never a pin), cut only by how many cabinets physically fit. Energy is that size x 4 hours. Export is said beside it and never picks a smaller line. (Tommy, 2026-12-30, "raise them to max what bess we can put"; it replaces the rule of the day before, which took the line that exports most.)
- **Front of the meter:** the battery sells to the grid, so it must charge and export. The size is the most any one line on the lot carries BOTH ways: the lower of its net load and its net generation less what is queued ahead. With no export on the lot there is no front-of-meter size and the check stops until ComEd approves some. A person may decide to size one on **net load capacity (power in)** anyway (`"basis": "net-load"` on the decision); every document then says net load capacity, shows net generation capacity (power out) beside it, and says it needs ComEd's export approval. The tracker's Meter Configuration column says which rule applies. (Tommy, 2026-12-30: "we should be finding the best feeder to connect to for the FOM and on that parcel".)
- How many cabinets fit is measured on the lot and recorded, `"fit": { cabinets, note }`. Until it is, the check says NOT CHECKED, and the finished package does not pass.
- A lot is found by its parcel numbers. An address lands in the street, and the nearest lot can be the neighbour's: the check refuses to use it.
- Sites that share one line share its capacity once.
- A line near the lot (within about 640 ft of it) that takes at least one more cabinet (62.5 kW) is a BIGGER OPTION. It is said first, with its distance. It never sizes the site by itself.
- Any other size is a person's decision, recorded as `{ line, by, date, note }`. No script and no desk makes one, and none cuts a size to a guess of the building's load.
- A line that was not read is never a pass. Another utility's site is named and left out of this check: the Utilities desk reads it (*Sites outside ComEd*, below).

## The steps

| # | Step | Owner | Done when |
|---|---|---|---|
| 1 | Add the row, status Run Report | The site team | Address, city, state, ZIP and any parcel numbers known |
| 2 | Find every parcel, run the size check | Cole (Land) | CLEAR, or STOP with the reason |
| 3 | Decide on a stop or a bigger line | Thomas | The decision is recorded |
| 4 | Feasibility study, go or no-go | Rhea (Dev Co) | Study at the cleared size |
| 5 | Feasibility report, underwriting, owner deck; 10% drawing | Morning run; Cole | Filed as drafts in the site's folder |
| 6 | Read the underwriting | Priya (CFO), then the committee | Return, load needed, break-even load, bill or assumption |
| 7 | Package check: every document at one size | Cole | The check passes with `--files` |
| 8 | Update the row, status Under Review | Values prepared for Thomas | Row, documents and check agree |
| 9 | Go, No-Go or On Hold | Thomas and the team only | A reason is written |
| 10 | After a Go: pre-application, permits, title, agreement, bills | Owen, Legal, Dana | See the desk notes |

The desks' own notes live in the jarvis repo (`agents/office/protocol.md`, THE SITE WORKFLOW).

## The commands

```
node scripts/site-size-check.js --tracker tracker.csv --decisions size-decisions.json --out <folder>
node scripts/site-size-check.js --pins <a,b,c> --meter FTM --kw 1000 --kwh 4000 --cabinets 16 --fit-note "how it was measured" --files "study.docx,design.pptx,model.xlsx"
node scripts/feasibility-run.js --address "<address>" --pins <a,b,c> --meter FTM --kw 1000 --kwh 4000
```

What a person knows of the hookup goes with it: `--meter BTM --host-peak 850`
(New Jersey's storage payment turns on both). `--drawing <folder>` takes the
folder `scripts/site-package.js` made for the site, and the deck's photograph
then marks the battery where the drawing stands it; another site's drawing is
refused.

The first ends with code 2 when any site is stopped. `feasibility-run.js` runs the same check itself for Illinois sites and writes nothing when the stated size is stopped. Outside Illinois it asks the Utilities desk's reader instead (*Sites outside ComEd*, below): a stated size over what the utility publishes at the lot writes nothing, a person's decision is given with `--by` and `--note`, and `--pins` takes the lot as the county writes it (`--pins "Block 12, Lot 3"`). The study is then judged on the line the check chose, even where the study's own point on the lot shows another line, and its next step names that line. The decisions file is the company's and never goes in this repository.

Site Finder says the same thing on the card: when the circuit it names does not reach the lot, it says how far away it is and what the lot's own line takes (`omega-lot-gap.js`, the one distance measure).

## Sites outside ComEd

Every morning the Utilities desk reads every intake site outside ComEd that has no size:

```
node scripts/utility-scrub.js --sheet intake.csv --previous utility-data.csv --out <folder>
```

The rule is `scripts/_lib/utility-scrub.js` (pure, `scripts/tests/tutilityscrub.js`); the run reads through `scripts/_lib/site-engines.js`, the same engines as everything else.

- **The lot is the sheet's own parcel numbers**, found in the public parcel layer around the address. The nearest lot is never used. A parcel that does not touch the rest is named and left out.
- **The figure is the largest the serving utility publishes at that lot**, load and generation each on its own, 150 ft either side of a wire. A bigger one near it is a BIGGER OPTION, never the size. Two sites on one line share it once.
- **A size is PROPOSED only when** the utility is settled, the lot is confirmed and the figure is a line's or a service point's. A map square is a ceiling. A point whose lot another company's map also covers, where the named one publishes nothing within 500 ft, has no settled utility: one electric bill decides it. Front of the meter takes the lower of power in and what is left of power out.
- **Nothing is filled in.** Not published is blank, never 0. A map that did not answer, or that its utility has closed (`access` on the registry entry), is said to be so, and yesterday's figure stands, marked with its date.
- **Every site says what is missing and who closes it**, and each utility gets one question for all its sites.
- It writes files only: the desk's table, `writes.json` (the fewest ranges that bring the desk's sheet up to date), the report and `fills.json`. It types in no intake sheet and contacts nobody.

The desk's Location column says where the property is, ahead of any address lookup, while the address is unchanged. An address no geocoder resolves can also be placed from a map link on the intake row.

## What it does not do

- It does not say ComEd will extend a line, or what that costs. Only a pre-application report does.
- It does not know the building's load. Behind the meter, a line with no export pays only on that load, so the bills decide the return.
- ComEd publishes each circuit as a strip about 150 ft either side of the wire. The distance is worked out from that strip and is approximate.
- It does not measure the room on the lot, setbacks or a flood zone. A person or the drawing does, and the count is recorded.
- The Illinois check reads Cook County parcel numbers. Elsewhere in Illinois it finds the lot from the address or coordinates. Outside Illinois the lot is found by the numbers given, a New Jersey Block and Lot included, and without them only a lot the address stands on counts; the nearest lot never does, and the memo says the lot is not confirmed.
