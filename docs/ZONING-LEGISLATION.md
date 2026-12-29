# Zoning & legislation, as reported (2026-11-09)

© 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

## Why

Section 2 of the site readiness checklist — Zoning & Land Use — was five
open evidence items and nothing else. Grid Atlas could not say that the
city a site sits in had paused data-center permits, or that a state bill
on large loads was moving. A competitor's tracker prompted the question
(Tommy, 2026-11-09: "take this site and find out what we can use"). What
was used is the **idea**. Every record here was gathered from a primary
public source or a news report, with the link on it. No compiled
commercial tracker is a source, and none may become one.

## What it reads at a pin

`omega-zoning-watch.js` (ES5, pure) takes the **county** of the pin — the
first five digits of the FCC census-block GEOID that the fiber lookup
already fetched — and the project type of the chosen profile, and returns

- **Local measures (county)** — the moratoria, zoning amendments and
  decisions on file for that county's governments, and
- **State measures** — the laws, bills, commission tariffs and rules on
  file for the state,

each record with its status as reported, the date, a one-line summary in
our words and the source link. Grid Atlas draws them under
*⚖ Zoning & legislation — as reported*, and the three due-diligence
profiles carry the two readings as rows (`cp-zl` / `cp-zs`, `bs-…`, `sc-…`).

## What it is not — the rules the module is built around

- **Not a legal status.** A record says what a source reported on the day
  it was read. Chamber passage is not enactment (`pending`, never
  `enacted`). There is **no pass**: the rows are *risk*, *conditional* or
  *unknown*, because a tracker that found nothing has cleared nothing.
- **Not complete.** "None on file" means the tracker holds no record for
  the county. It is conditional, and its note says the coverage is
  incomplete and to ask the planning department.
- **Not a parcel determination.** The pin gives the county, never the
  municipality. A city's measure applies inside that city, and the note
  says so. When the searched address names the city, that city's measures
  lead their rank — the hint orders, it never filters.
- **An expiry date that has passed is a question.** Moratoria get extended.
  An in-force record past its reported expiry reads "expiry date passed —
  confirm", never "lapsed" and never "in force".
- **Read the measure.** Several moratoria carry size thresholds (75 MW in
  Edmond and, after amendment, Oklahoma City; 5 MW in Bloomington; 1 MW in
  Santa Fe County). Whether a 1 MW container is caught is in the text, not
  in this tracker.
- Not legal advice.

## The dataset — `data/zoning/measures.json`

246 records for eighteen states, built 2026-12-27 (181 for eight states on
2026-11-09; the battery research of 2026-12-27 added ten PJM states and more
of Illinois):

| State | Records | State-level | Local | Local moratoria reported in force | On file for |
|---|---:|---:|---:|---:|---|
| Alabama | 20 | 4 | 16 | 10 | every subject |
| Arkansas | 26 | 12 | 14 | 5 | every subject |
| Delaware | 1 | 1 | 0 | 0 | battery storage only |
| Illinois | 34 | 6 | 28 | 14 | every subject |
| Indiana | 8 | 1 | 7 | 2 | battery storage only |
| Kansas | 26 | 7 | 19 | 8 | every subject |
| Kentucky | 4 | 1 | 3 | 0 | battery storage only |
| Maryland | 8 | 2 | 6 | 0 | battery storage only |
| Michigan | 9 | 1 | 8 | 4 | battery storage only |
| Missouri | 26 | 9 | 17 | 8 | every subject |
| New Jersey | 5 | 2 | 3 | 0 | battery storage only |
| New Mexico | 18 | 10 | 8 | 4 | every subject |
| North Carolina | 1 | 1 | 0 | 0 | battery storage only |
| Ohio | 20 | 9 | 11 | 6 | every subject |
| Oklahoma | 22 | 12 | 10 | 8 | every subject |
| Pennsylvania | 7 | 2 | 5 | 0 | battery storage only |
| Virginia | 10 | 3 | 7 | 0 | battery storage only |
| West Virginia | 1 | 1 | 0 | 0 | battery storage only |

"In force" is as the tracker reads each record on the build date (a
moratorium whose reported expiry has passed is not counted). By subject:
169 touch data centers / large loads, 95 battery storage, 15 EV charging.
434 source links: 182 primary (legislature, commission, municipal), 252
news.

**A state may be on file for some subjects only.** `coverage` in the file
names them (`"MI": ["bess"]`); a state with no entry is on file for every
subject. The ten states added on 2026-12-27 were researched for battery
storage, so a data-center or EV-charging reading there is still "no
coverage", never "none on file": a reading nobody took is not a reading.
`omega-zoning-watch.js match()` is the one place that rule lives.

Each record: `id`, `state`, `level` (state · county · municipal — a township
is municipal), `jurisdiction`, `countyFips[]`, `subjects[]`, `type`,
`effect` (restrictive · enabling · procedural · fiscal), `title`, `status`
(proposed · pending · enacted · active · rejected · expired · withdrawn ·
watch), `statusDate`, `effective`, `expires`, `summary`, `note`,
`confidence`, and `sources[]` with `url`, `publisher`, `kind`
(primary · news) and `retrieved`.

### How it was gathered

Four research passes (two states each) searched for measures from 2023 on,
and were required to OPEN a supporting page for every record and to drop
any record they could not support. Nine records were then re-read against
their sources independently (Santa Fe County, City of Foley, Alabama
SB 270's enrolled text, City of Mattoon, the Ohio commission's AEP order,
Webster and Nodaway counties, Oklahoma City, Sedgwick County): all nine
matched. That is a sample, not an audit — `confidence` and `note` on each
record say what was and was not confirmed, and many dates are the report's
date rather than the vote's.

Three moratoria stated a fixed term and a start date but no end date; their
`expires` is computed and their note says so.

**The battery pass of 2026-12-27** (for the Site Finder's battery study,
`docs/BESS-QUALIFICATION.md`) worked the same way for Illinois and for ten
states with PJM territory: a page opened for every record, a record dropped
when it could not be supported. 65 records were added and one (Grundy
County's 2025 pause) was replaced by a fuller reading of the county's own
legislative file. Two records the research itself marked low confidence (a
village board's discussion, a county pause reported once) were left out, and
so was everything the research listed as found but not verified (44 items):
they are leads for a person, not records. Illinois's new records are mostly
municipal battery moratoria, which matter because the state's county siting
statute (55 ILCS 5/5-12024) does not reach a municipality.

## Keeping it true

```bash
node scripts/check-zoning-measures.js
```

asks every source link whether it still answers and lists the dead ones
(it does not read pages and cannot see a status change). When it was built,
287 of 292 answered, none were dead, four belonged to one news site that
refuses scripts and one was rate-limited.

To add or correct a record, edit the JSON by hand with the source open,
set `retrieved`, and run `node scripts/tests/tzoningwatch.js` — it holds
the shape of every record (a status from the vocabulary, county FIPS that
belong to the state, an https source with a publisher and a date, no
commercial tracker as a source) and runs the whole file through the judge.

## A portfolio

`scripts/fiber-confirm-portfolio.js` now adds the county and the reported
local measures for data centers, battery storage and EV charging to every
row, saying for each whether the measure names the site's own city or only
shares its county.

## Not built

- **It goes stale.** Nothing refreshes it. Local measures in particular
  move monthly: this is a snapshot of 2026-12-27 (the eight original
  states' records were last read on 2026-11-09) and says so on screen
  ("tracker as of"). A scheduled research pass that proposes changes for
  review is the obvious next step.
- **Eighteen states, ten of them for battery storage only.** Elsewhere, and
  for the other subjects in those ten, the rows read unknown — "no
  coverage". Several PJM states are thin (one state-level record each for
  Delaware, North Carolina and West Virginia): thin is what was found and
  supported, not a finding that nothing else exists.
- **County, not municipality.** A point-in-city test (Census places) would
  turn "same county" into "inside the city limits".
- **Not the zoning itself.** It does not know a parcel's district or what
  is permitted there; those stay open evidence items in the checklist.
- **No bill tracking by API.** State bills were read from legislature pages
  once; a session's later actions are not followed.
- Counties without zoning authority (most of unincorporated Alabama and
  Missouri) pass moratoria whose enforceability is contested; the notes
  flag it where the source did, the tracker does not judge it.
