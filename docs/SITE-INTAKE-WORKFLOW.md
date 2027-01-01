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
- A line that was not read is never a pass.
- **Another utility's site is sized too** (Tommy, 2027-01-01: "lots of these sites unsized still ... this should never happen"). Give the check the figure that utility publishes for a battery taking power IN, as a recorded reading (`--readings`, below): the line or circuit, power in, power out, the queue, the source and its date. A range is sized on its low end. The size is always PROPOSED until the utility confirms the circuit.
- **A gap is never silent.** A site with no published power in writes an urgent request for the Utilities desk (`utility-requests.json` and `.md`) naming the site, what is missing and where it was looked for, and the check ends with code 2.

## The steps

| # | Step | Owner | Done when | Sets off |
|---|---|---|---|---|
| 1 | Add the row, status Run Report | The site team | Address, city, state, ZIP and any parcel numbers known | Cole |
| 2 | Find every parcel, measure the cabinets that fit, run the size check | Cole (Land) | CLEAR, or the gap is named | Rhea and Naomi, or Reese |
| 2a | Find the missing utility figure, urgent | Reese (Utilities) | The figure with its source, or who must give it | Cole |
| 3 | Decide on a stop or a bigger line | Thomas | The decision is recorded | Cole |
| 4 | Feasibility report and interconnection plan | Cole | Filed at the cleared size | |
| 5 | 10% drawing | Rhea (Dev Co) | Filed in the site's Engineering folder, checked against the size | Cole |
| 6 | Underwriting model (the IRR) | Naomi (Underwriting) | Filed, linked on the tracker, checked against the size | Nora |
| 7 | Draft offer and Site Host Agreement, as a Word file | Nora (Sales) | Filed in the site's folder, the fee from the model | Legal |
| 8 | Read the agreement, record the result and the time it took | Legal desk | Changes needed, counsel recommended, or signed off; linked on the tracker | Nora, or Thomas |
| 9 | Package check: every document at one size; status Under Review | Cole | The check passes with `--files` | The team |
| 10 | Go, No-Go or On Hold | Thomas and the team only | A reason is written | |
| 11 | After a Go: pre-application, permits, title, bills | Owen, Legal, Dana | See the desk notes | |

Each step sets off the next as soon as it is filed. Nothing reaches a host or counsel until Thomas approves it. Sending an agreement to counsel is a later step.

The desks' own notes live in the jarvis repo (`agents/office/protocol.md`, THE SITE WORKFLOW).

## The commands

```
node scripts/site-size-check.js --tracker tracker.csv --decisions size-decisions.json --out <folder>
node scripts/site-size-check.js --pins <a,b,c> --meter FTM --kw 1000 --kwh 4000 --cabinets 16 --fit-note "how it was measured" --files "study.docx,design.pptx,model.xlsx"
node scripts/feasibility-run.js --address "<address>" --pins <a,b,c> --meter FTM --kw 1000 --kwh 4000
```

Another utility's site, on the figure read from that utility's own map:

```
node scripts/site-size-check.js --tracker tracker.csv --readings readings.json --out <folder>
```

`readings.json` is `{ "<site ID>": { "utility", "line", "load", "generation", "queue", "ft", "source", "date" } }`, in kW. A figure is typed only when it was read, and its source says where.

An agreement as a Word file, on the editor's own form:

```
node scripts/site-host-word.js --in site.json --out <folder>
```

The first ends with code 2 when any site is stopped. `feasibility-run.js` runs the same check itself for Illinois sites and writes nothing when the stated size is stopped. The study is then judged on the line the check chose, even where the study's own point on the lot shows another line, and its next step names that line. The decisions file is the company's and never goes in this repository.

Site Finder says the same thing on the card: when the circuit it names does not reach the lot, it says how far away it is and what the lot's own line takes (`omega-lot-gap.js`, the one distance measure).

## Sites outside ComEd

Every morning the Utilities desk reads every intake site outside ComEd that has no size:

```
node scripts/utility-scrub.js --sheet intake.csv --previous utility-data.csv --out <folder>
```

The rule is `scripts/_lib/utility-scrub.js` (pure, `scripts/tests/tutilityscrub.js`); the run reads through `scripts/_lib/site-engines.js`, the same engines as everything else.

- **The lot is the sheet's own parcel numbers**, found in the public parcel layer around the address. The nearest lot is never used. A parcel that does not touch the rest is named and left out.
- **The figure is the largest the serving utility publishes at that lot**, load and generation each on its own, 150 ft either side of a wire. A bigger one near it is a BIGGER OPTION, never the size. Two sites on one line share it once.
- **A size is PROPOSED only when** the utility is settled, the lot is confirmed and the figure is a line's or a service point's. A map square is a ceiling, unless it names the one circuit that serves it (AEP Ohio's does): then the square's figure is the proposed size until the utility confirms the circuit, and two sites on one circuit share the circuit's figure once. A point whose lot another company's map also covers, where the named one publishes nothing within 500 ft, has no settled utility: one electric bill decides it. Front of the meter takes the lower of power in and what is left of power out.
- **Nothing is filled in.** Not published is blank, never 0. A map that did not answer, or that its utility has closed (`access` on the registry entry), is said to be so, and yesterday's figure stands, marked with its date.
- **Every site says what is missing and who closes it**, and each utility gets one question for all its sites.
- It writes files only: the desk's table, `writes.json` (the fewest ranges that bring the desk's sheet up to date), the report and `fills.json`. It types in no intake sheet and contacts nobody.

The desk's Location column says where the property is, ahead of any address lookup, while the address is unchanged. An address no geocoder resolves can also be placed from a map link on the intake row.

## What it does not do

- It does not say ComEd will extend a line, or what that costs. Only a pre-application report does.
- It does not know the building's load. Behind the meter, a line with no export pays only on that load, so the bills decide the return.
- ComEd publishes each circuit as a strip about 150 ft either side of the wire. The distance is worked out from that strip and is approximate.
- It does not measure the room on the lot, setbacks or a flood zone. A person or the drawing does, and the count is recorded.
- The flood zone is read over the WHOLE LOT. Since 2027-01-01 a Site Finder study does this itself (`api/_lib/site-water.js lotFlood`): the
  zone under the address pin says nothing about the ground a battery stands on. A study made before that date says "outside the floodplain"
  off the pin alone, so read the map again for those.
- It reads Cook County parcel numbers. Elsewhere it finds the lot from the address or coordinates.
