# Site Finder — property browser with a circuit capacity ledger

A property browser over C&I sites, led by energy score, available hosting
capacity, and a selected battery size. Saving a site keeps it in the workspace;
placing a hold records the team's allocation against its named feeder.

## September 2026 workflow update

Cards and detail panels lead with the server-calculated energy assessment.
Filters include minimum energy score, available hosting kW range, battery kW,
and metered/modelled/unknown load evidence. Saved sites remain visible when
prospecting filters change. Unknown capacity does not qualify for a numeric
hosting threshold. ComEd is the fully connected capacity territory; other
locations retain site and market details without an invented feeder.

The detail workflow connects energy, battery sizing, feeder, hold, contacts,
and the cost estimator. Address searches use the same canonical saved-site ID
for both saving and holding. Holds use the selected kW/duration and keep the
site in the saved list. They are internal team allocations, not utility
reservations or guarantees of interconnection.

`omega-site-saves.js` stores sites, size, service evidence and estimates in the
existing `sites` collection; `capacityAllocations` remains the feeder ledger.
Local fallback requires a resolved org and user and is explicitly labelled.
Legacy unscoped browser records require explicit migration, and local changes
are not silently uploaded when connectivity returns.

Scoring, energy modelling, pricing and value-stack arithmetic run in the
authenticated APIs. Public cost/value-stack files retain presentation metadata
only. See [server configuration and contracts](sitefinder-server-config.md)
for deployment, Crexi credentials, field mapping and endpoint verification.
Crexi owner, occupant and broker roles remain separate; an absent listing is
not evidence that a property is off market. Live feed verification requires
the actual access details and a representative response.

## Files

| File | Scope | Notes |
|---|---|---|
| `clearsky-sitefinder.html` | tenant page | The sales surface. ES5, single file. |
| `omega-capacity-ledger.js` | **shared platform** | Circuit allocation math + shared claims. Tenant-neutral: no ComEd, no Cook County, no ClearSky. Should be checksum-identical across tenants. |
| `omega-listings-source.js` | **shared platform** | Swappable property providers behind one normalized shape. |
| `omega-comed-layers.js` | **shared platform** | ComEd hosting capacity, C&I parcels and Illinois Shines. Lifted out of `comed-capacity.html` so both tools draw from one definition. Also exposes the polygons as rows (`hostingIn`, `feederAt`, `capacityOf`) so a parcel can be told its circuit without a second query. |
| `omega-comed-listings.js` | **shared platform** | Registers the Capacity Finder's own parcels and EDC listings as a Site Finder provider, and joins each record to its circuit. Utility-specific by design, which is why it is not in either file above. |
| `firestore-capacity.rules` | rules | The `capacityAllocations` block only, same shape as `firestore-sites.rules`. Paste after `/sites`, before `/omega_orgs`. Defines no root-level helpers. |
| `check-rules.js` | tooling | Structural validator for the merged rules file. Run it before every deploy. |
| `verify_counties.py` | pipeline | Finds a county's parcel endpoint and reads its **real** field names off a live record. Nothing gets harvested until it has. |
| `build_ci_bundles.py` | pipeline | Harvests C&I parcels per county, clips to ComEd feeder buffers, emits one bundle per county plus a manifest. |
| `build_biz_layer.py` | pipeline | Post-pass over the bundles: adds the operating business from OpenStreetMap and EPA FRS, plus the industrial-park fields. |
| `counties.json` | pipeline | The endpoint registry and the two class schemes. `verified: false` means "field names nobody has read yet", not "county we do not cover". |

The four `omega-*.js` files are shared-platform files. They need to travel
upstream, not live only in one tenant repo. `omega-comed-listings.js` is the
one that knows about both a utility and a listings provider; that pairing is
why it is its own file rather than an addition to either side.

## Deploying

1. Drop the page and all four `omega-*.js` files at the repo root next to
   `omega-brand.js`, and the parcel bundles (`ci-manifest.js`, `ci-<county>.js`)
   wherever `DATA_HOSTS` points.

   Load order in the page is not arbitrary — `omega-comed-listings.js` reads
   both of the files above it and refuses to register with a console error if
   either is missing:

   ```html
   <script src="omega-capacity-ledger.js"></script>
   <script src="omega-comed-layers.js"></script>
   <script src="omega-listings-source.js"></script>
   <script src="omega-comed-listings.js"></script>
   ```

2. Add the rewrite to `vercel.json`, matching the existing tool entries:

   ```json
   { "source": "/sitefinder", "destination": "/clearsky-sitefinder.html" }
   ```

3. Add `sitefinder` to `requiredTools` in `config.js` for any tenant that
   should see it.
4. Paste `firestore-capacity.rules` into the merged rules file,
   directly after the closing brace of `match /sites/{siteId}` and before
   `match /omega_orgs/{orgId}`. It declares **no root-level helpers** — every
   function in it is scoped inside its own match block, and it calls only
   `signedIn()`, `userOrg()`, `ownsDemoBucket()` and `isAdmin()`, which
   already exist and are not modified.

5. Check it before deploying:

   ```
   node check-rules.js firestore.rules
   ```

   The validator catches the three failures that have actually cost time on
   this database: a function called but never defined (the `callerEmail()`
   bug, which makes the whole ruleset fail to deploy so the console keeps
   running an older version nobody can identify), a function defined twice at
   the same scope, and unbalanced braces. It also prints, per match block,
   exactly which shared helpers that block depends on — which is the part a
   human has to review, because a helper that exists but means something
   different than you assumed deploys perfectly and misbehaves quietly.

   Duplicate detection is scope-aware on purpose: `myOrgRecord()` legitimately
   exists in both `/intake_projects` and `/intake_requests`, and `parent()` in
   three subcollections. A global name count would flag all of those.

The page works with no Firestore at all. Without it the ledger runs in-tab
only and the source chip reads **Local only** — said out loud rather than
failing quietly, because a tool whose whole job is stopping two reps from
colliding is worse than useless if it silently isn't sharing.

## The map is the background

It runs full-bleed beneath everything and the results rail floats over it, so
the hosting-capacity shading is always visible behind the cards rather than
squeezed into whatever is left of the viewport. Zoom sits top-right because the
rail now occupies the top-left corner.

Three layers, all from `omega-comed-layers.js`:

| Layer | Source | Notes |
|---|---|---|
| Hosting capacity | live ArcGIS via the worker | Drawn from zoom 12. Shaded **net of `Feeder_Q`** — see below. |
| C&I / industrial parcels | `ci-manifest.js` + one `ci-<county>.js` per county | Drawn from zoom 13; below that the canvas stalls. Only the counties the viewport touches download — see below. |
| Illinois Shines solar | `ilshines-sites.js` bundle | ZIP centroids, not sited coordinates. Said out loud whenever the layer is on. |

The layers live in a shared file rather than being copied into this page. Two
copies of the ArcGIS query would drift within a month and the two tools would
then disagree about how much capacity a circuit has, which is the one thing
they must never do.

Polygons sit in their own Leaflet pane below the markers. Without that the
capacity fill lands on top of the pins whenever the ArcGIS call is the slower
of the two — a race that reads as a rendering bug.

**Shading is net of the queue by default.** ComEd never subtracts `Feeder_Q`
from its own published figure, so a circuit advertising 15,620 kW with 4,895 kW
queued is really about 10,725. Colouring by the headline sends reps at capacity
that is already spoken for. It is a setting rather than a hardcode because an
engineer sometimes wants the published number, but the default is the honest
one.

Bundles load as `<script>` tags rather than `fetch()`: they are served from a
different host than the tenant page, and a script tag is not subject to CORS.
`DATA_HOSTS` falls back to `tools.csebuilders.com` for a tenant that has not had
them deployed to its own domain.

### Parcels are sharded per county

C&I across the whole territory is 150–250k parcels. As one script tag that is
30–50 MB and the tab is unresponsive before the map draws. So the build emits
one bundle per county and a manifest carrying each shard's bbox, and the page
downloads only the counties its viewport touches — once each. Pan west out of
Cook and Kane arrives; pan back and nothing is re-fetched.

**A shard that fails is named.** This is the part that matters and the part
that is easy to regress. The layer reports *"These counties did not load: will"*
and the legend shows the count that did draw alongside that message, rather
than a shortened list that looks complete. A rep reading an empty corridor as
no opportunity is the specific outcome the whole tool exists to prevent, so:

- `loadCI(cb, bbox)` reports only the shards **that bbox asked for**. Failures
  accumulate for the life of the tab (`ciFailed()` still has the full list),
  but a county that failed once must not keep warning after the rep has panned
  away — a warning about something off screen is noise, and noise is how a real
  one gets ignored.
- `refreshCI` passes the error through **whether or not rows came back**. A pan
  that pulls three counties and loses one draws a map that looks fine;
  suppressing the error because something loaded is exactly the quiet wrong the
  naming is for.
- The page shows the layer's own message. It used to say "ci-industrial.js is
  not deployed on this tenant", which was true when parcels were one file and
  is a wrong answer now that a tenant can have twenty-four counties working and
  one absent.

A tenant with no manifest at all still works: the layer falls back to the old
single `ci-industrial.js` and says so in the diagnostics.

## Settings

One panel, two kinds of thing, deliberately not mixed:

**What the map means.** Circuit product (Battery / Large load / Solar) selects
which hosting-capacity column is shaded *and* which one the ledger meters, so
the two can never disagree. Changing it re-registers every row. Prospecting
palette vs ComEd's own three bands. Net-of-queue shading.

**What the cards show.** Eleven fields, each switchable. Deliverable kW and
address are pinned — an address with no kW is a row, not a result.

Card fields are **display only**. Turning one off does not stop it loading,
does not change a filter, and does not change a score; the drawer still shows
everything. A setting that silently changed the data behind a number would be
worse than no setting.

## The ledger

```
nameplate
  − other developers' queue      (Queue_RD / Feeder_Q from hosting capacity)
  − our filed projects           (firm)
  − our live holds               (soft, expiring)
  = sellable
```

Claim stages carry different weight. This is the part that matters:

| Stage | Consumes | Expires | Meaning |
|---|---|---|---|
| Prospect | no | — | A bookmark. Circuit stays open to everyone. |
| Held | yes | 30 days | Held while the deal is worked. |
| Proposal out | yes | 30 days | Priced and delivered. Still no utility filing. |
| Application in | yes | never | Filed. Committed until withdrawn. |
| IA executed | yes | never | Signed. Firm. |
| Energized | yes | never | Operating. Permanent. |
| Released | no | — | Capacity returned. Record kept. |

Design decisions worth knowing about, because they are choices and not
defaults:

- **Overselling is blocked at the write, not warned about after.** A second
  rep trying to hold 900 kW where 500 remains gets a refusal naming the number
  and telling them what to do about it. There is a `force` flag for a manager
  override, which is the only path to an oversubscribed circuit.
- **Soft holds expire.** A hold with no expiry is not a hold, it is an outage —
  the rep leaves, nobody remembers, and the circuit is dead stock forever.
  Lapsed holds stop consuming capacity automatically but stay visible so the
  site can be renewed rather than rediscovered cold.
- **Third-party queue is subtracted first.** Capacity already spoken for by
  other developers' pending applications was never ours. A tool that shows
  nameplate as "available" sells it twice a week.
- **Releasing never hard-deletes.** Status goes to `lost`. Who held what and
  when is the audit trail that settles it when two reps both think they had it
  first.
- **Two ceilings are always reported separately.** Load-driven and
  circuit-driven, with the binding one named. Collapsing them is how a proposal
  promises 900 kW on a circuit with 200 kW left.

The oversell check runs in the browser, and a browser is not a trust boundary.
The rules enforce what rules can enforce: tenant isolation, id shape, an
immutable circuit and site, a status from the known list, kW bounds, and a
90-day ceiling on how long a soft hold can park capacity. They cannot sum a
query, so the arithmetic cannot be reproduced there at any price. A patched
client can still oversell a circuit; it cannot reach another tenant, move a
claim between circuits, or hold capacity forever. **See open question 2.**

### Scoping follows `/sites` deliberately

Own org, demo bucket, `isAdmin()`. Nothing else.

Not `isConsoleViewer()` — a claim carries a site address and the rep working
it, and sunesol.com and ogisolar.com already read `/projects` across orgs.

Not `isOmegaStaff()`, and this is the one that matters: in the merged rules
that means `isAdmin()` **or any active rep on any domain**, which is wider
than the name suggests. `/sites` makes exactly this call and this follows it.

Not `isPortalAdmin()` — an outside partner has no business reading which
circuits a tenant has locked up.

Status **is** enumerated here, unlike `/sites`, and the difference is
deliberate. On `/sites` an unknown status renders as `identified` and the row
still works. Here the status decides whether the claim consumes capacity at
all: an unrecognised value reads as `prospect` and quietly frees a circuit
somebody believes they have locked. That is a wrong number in front of a
customer, so it is refused at the database. Keep the list in step with
`L.STATUS` in `omega-capacity-ledger.js`.

Delete is admin-only, which also differs from `/sites`. A site row is a
working sales record; a capacity claim is a lock, and who held what and when
is what settles a dispute. Releasing sets status to `lost`, which returns the
capacity immediately and keeps the row.

## Wiring a real property source

`omega-listings-source.js` ships three providers, and `omega-comed-listings.js`
registers two more when it is loaded:

```js
SRC.use("comed");         // the map's own parcels + EDC listings (default when present)
SRC.use("comed-listed");  // the on-market subset only
SRC.use("demo");          // deterministic sample data
SRC.use("harvest");       // reads a finished prospects.json
SRC.use("propertyshark");
```

The page picks `comed` if it registered and falls back to `demo` if it did not,
so a tenant without the bundles still gets a working tool rather than an empty
rail.

### The `comed` provider

It browses the same parcels the map draws, which is the point: the Site Finder
was otherwise showing sample properties next to a real capacity map, and the
two disagreeing on screen is worse than either alone.

Three things it does deliberately:

- **Circuits come from the polygons already in memory.** `hostingIn()` caches
  the hosting rows for the viewport and `feederAt()` is a point-in-polygon
  against that cache, so 400 parcels cost zero extra calls and the draw layer
  and the cards can never disagree about a circuit.
- **A blank circuit stays blank.** `feederId: null` is a real answer. A card
  with no circuit tells a rep to check; a card with the wrong one tells them to
  quote a number that is not there. Listings pinned to a ZIP centroid get no
  circuit at all and say why.
- **Partial failures reach the header.** `lastNote` carries hosting outages,
  the named county shards that did not load, and how many rows the cap dropped.
  Truncation drops the least interesting first — biggest deliverable circuit,
  then biggest site — rather than whatever the bundle happened to list last.

`estimateSqftFromAcres` is **off** by default. Parcels carry acreage, never
building area, and modelling one from lot coverage is a guess that drives the
load ceiling on the card. A null kWh reads as "we do not know"; an invented one
reads as measurement.

### Building the parcel bundles

```
python3 verify_counties.py  --registry counties.json --discover --county will
python3 verify_counties.py  --registry counties.json --probe will --url ... --write
python3 build_ci_bundles.py --registry counties.json --data data/ --out dist/
python3 build_biz_layer.py  --data data/ --dist dist/
```

`verify_counties.py` will not set `verified: true` without having read a live
record, and will not guess a column — where it cannot identify one it leaves
null, because a null renders as blank and a wrong one renders as data. That
rule is in place because guessing field names has cost real time on this
project twice.

Two things in `build_ci_bundles.py` are load-bearing and not obvious:

- **The class filter runs on the server.** Cook has ~1.8M parcels; downloading
  them to discard 95% is a day of paging. Every non-Cook county uses the same
  IDOR codes, so it is one `where` clause reused 25 times. Cook publishes no
  class on the parcel layer and is handled separately.
- **The territory test is the feeder buffers, not the county list.** ComEd
  reaches into ~25 counties and serves none of the outer ones whole. Shipping a
  parcel we cannot sell into is worse than missing one — a rep works it, gets
  to interconnection, and finds the wrong utility. Every parcel is tested
  against layer 75 and dropped if it is outside, and those drops are expected
  rather than a failure.

An unverified county in `counties.json` is not a missing county. It is a county
whose field names nobody has read off a live record yet.

### Who is operating the site

A parcel file answers "who owns this" with the assessor's owner of record,
which on industrial land is a holding company, a trust, or a tax agent in
another state. None of those answer the phone. `build_biz_layer.py` is a
post-pass over `dist/` that adds the business actually operating there:

| Field | From | Notes |
|---|---|---|
| `biz`, `bizSrc` | OSM tags / EPA FRS | Becomes `owner.name`; the assessor's name moves to `ownerOfRecord`. |
| `bizPhone` | OSM `contact:phone` | EPA publishes no phone. Most parcels won't have one. |
| `bizKind` | OSM `industrial=` / `building=` | Drives the EUI, so this is a number and not a label — see below. |
| `parkName`, `parkN` | OSM named `landuse=industrial` | Only rendered at three or more parcels. |

Run it after `build_ci_bundles.py`; it rewrites each bundle in place and is
idempotent. Never running it is also fine — the card reads
`str(r.biz) || str(r.owner)`, so a bundle without these degrades to the owner
of record rather than breaking.

**Both sources are free to harvest and free to redistribute**, which is the
whole reason they were picked over a commercial POI feed. Where the same
operator appears in both, they merge: EPA's name wins because a permit is
evidence something is running on the site *today*, and OSM's phone survives
because that is the field EPA does not publish.

**`bizKind` moves the load ceiling.** Everything in the bundle is
industrially classed by definition, so `clsLabel` reads "Industrial" on a
foundry and on a cold store alike — and those model at 48 and 96 kBtu/sqft.
The business kind is the more specific signal and outranks the assessor class
for that reason.

**A parcel with no business is not a failed lookup.** It is an owner-occupied
building nobody has mapped, and the card says owner of record instead. Expect
a match rate well under half and read it that way.

#### Why this is a harvest and not a live Places search on pan

It is tempting to bind a map `moveend` to a Places viewport search and let
pins appear. Don't:

- **It truncates silently.** Places returns 20 results a page and 60 at most
  per viewport, so coverage becomes a function of how far a rep happened to
  zoom. This is the same failure that once returned 1 business licence across
  113 parcels.
- **It is billed per call and the key would sit in client JavaScript**, fired
  on every pan. The rule already written down for Crexi applies unchanged: one
  billed lookup per site opened, cached for the session, never in bulk over a
  sweep.
- **The results can't be kept.** Google's terms do not let you store that data
  in the ledger afterwards, which is the entire point of a prospect list.
- **A keyword string is not a filter.** `"warehouse industrial logistics"`
  returns what a relevance model thinks those words mean, and returns
  something different next month. The harvester queries tags, so the same
  query twice returns the same features.

Live per-site enrichment is a real and separate thing, and it belongs on the
card a rep opens rather than on every pan.

### The imported Crexi snapshot: finishing the map

The Cook County snapshot (3,677 listings for `chileasing.com`) was geocoded
once, in `scripts/prepare-site-catalog.js`, with the Census batch geocoder —
and only a batch `Exact` match on a cleanly parsed address was kept. A
quarter of the catalogue (881 rows: suites, ranges, corner listings, and
anything the address regex could not split) had no pin and only appeared in
a text search.

`api/_lib/geocode-listings.js` is the second and third pass, shared by the
prepare script and the staff **Match remaining locations** button in the
catalogue panel (`POST /api/site-catalog {action:'geocode'}`, staff only):

1. Census one-line geocoder, several spellings per address (range → first
   number, suite/unit dropped, `NWC A & B` → each street). A hit is
   `geocode.status:'matched'`, street-interpolated, never rooftop.
2. Whatever the geocoder cannot place takes the median position of the
   MATCHED listings in its ZIP, else its city — `status:'approximate'`,
   `area:'ZIP 60077'`. The row is on the map and in a bounds search, the
   card says the pin is an area centre, and it carries the same `approx`
   flags as a ZIP-centroid search pin: no circuit attributed, capacity
   cannot be held, and opening the card tries to fix the pin first.

Each server call works for about 38 s, publishes a new catalogue version
and reports progress; the page loops until `done`. **Nobody has to press
it:** `api/logic-worker.js` (the five-minute Vercel cron) runs one pass per
tick for the first workspace whose catalogue is not marked `matchingDone`,
so a 3,677-row import finishes its own map within the hour. The button
remains for an immediate run. A row with no ZIP or
city that any matched listing shares stays unplaced and searchable. The
manifest now carries `located`, `approximate` and `unmatched`.

### The pin goes on the lot, by the county's own record

A Census match is measured along the street centreline: a few metres out for
a storefront, the wrong lot for land (62 Rich Road, DeKalb, sat on the road).
`api/_lib/parcel-locate.js` is the fourth pass, run by the same button and
the same worker once the Census pass is done:

1. **On the parcel.** The county's parcel record whose SITE ADDRESS is the
   listing's (number, street, direction and type where both state one; the
   county's town or ZIP agreeing, or the record within 2.5 km of the street
   match where the county fills in neither). The pin goes inside the polygon.
   Cook County is read from the Assessor's open data: address → PIN → the
   parcel's coordinates.
2. **At the county's address point**, where the county publishes its address
   register and not its parcels' addresses. The point is on the building.
3. **Between its two neighbours' lots**, when no record carries the number:
   the nearest recorded number below and above on the same street and the
   same side, no more than 24 numbers and 300 m apart.

`geocode.precision` is `parcel`, `address` or `between`, with `county`, `pin`
and the street match it replaced; a row no county could place keeps its
street position, is marked `parcelTried`, and says "street position, not the
lot". Nothing is guessed: a listing with no house number is never asked, two
same-address records with nothing to tell them apart place nothing. A moved
pin loses the circuit read at the old point, and the circuit pass reads it
again. The parcel layers are `omega-parcel-sources.js`'s; `ADDRESS` and
`REGISTERS` in the module say which fields hold the address, county by
county, and a county that moves or renames one is fixed there. The manifest
carries `parcel`, `addressPoint`, `betweenLots`, `parcelTried` and
`parcelsDone`; `{action:'geocode', reset:'parcels'}` asks the counties again.

**Pass 2 (2026-12-09)**, after "1125 S Main Street H, Lombard" sat on South
Main Street 190 m from its storefront:

- **Two more registers.** DuPage County's address points (`dupage-points`,
  asked after its parcel layer: a shopping centre is one lot under one site
  address and its other numbers are only in the register) and Cook County's
  (`cook-points`, the county's open-data copy, asked after the Assessor).
- **A unit is its own point** where a register keeps one. The listing's unit
  is read off its address (`H`, `Gu-1`, `p512`, `#Suite B`); the point with
  that unit is the pin, else the building's own point.
- **Between two lots no longer ends the search.** The guess is held while the
  later registers are asked for the address itself, and is used only when
  none has it.
- **The address is read more ways**: a numbered highway is one name however
  it is written (`Us-20`, `US Highway 20`, `IL-157`, `State Rte 15` → `HWY
  n`, asked by its number), `St.` is `SAINT`, a direction a county column
  cut short (`PKWY WES`) is still a direction, a town written after a comma
  is not part of the street.
- **The street as the Census reads it.** A listing that says "Armitage
  Street" for Armitage Avenue finds no record under its own wording; the
  county is asked again in the wording of the Census match that placed the
  row (same house number, same town, ZIP and distance checks), and the row
  says so (`geocode.askedAs`). Only another wording of the SAME street: the
  two names share a word and any number in one is in the other (the Census
  put "Illinois Route 157" on Illinois Ave; that is refused).
- **`PASS`** is the pass number, stamped on each row (`geocode.parcelPass`)
  and on the manifest when a catalogue is finished (`parcelsPass`). A row an
  earlier pass left on the street, an area centre or between two lots is
  asked once more by a later pass; a row on its parcel or its address point
  never is. The worker re-opens a catalogue finished under an earlier pass,
  and the page's **Match remaining locations** is live while one is owed
  (`locationsOwed`). Raise `PASS` when a source is added or an address is
  read a new way.

### The circuits are read once, on the server

A listing's serving circuit and its published hosting capacity used to be
read in the browser from the polygons drawn for the map's current view.
That is fine for a screen of pins and useless for a county: the phone app
lists a hundred listings across Cook County, the polygon layer refuses an
extent that wide (`ATTRIB_MAX_DEG`), and every card said "Circuit unknown".

`api/_lib/circuit-attribution.js` asks ComEd once per matched listing, down
the same ladder the desktop probe walks: layer 75 within 46 m (the circuit
at the address), then the block the point is IN on layers 74, 73, 72 and 71
(sixteenth-section to township: the best circuit in the block; the finer
layers have holes inside the territory, so only an empty TOWNSHIP, asked
right after layer 74, means the point is outside ComEd). The service
constants live in `api/_lib/comed-service.js`. The row records which grain
answered (`circuit.layer`, `addressResolved`, `grain`) and the card, the
drawer, the map pin and the export say "best circuit in the block" for
anything but layer 75. It writes the
answer onto the row: `feederId`, `sub`, `nameplate`, `queue` and a
`circuit{attempted, status:'attributed'|'none', at, service}` record. An
area-centre pin is never asked. `api/logic-worker.js` runs one pass per
tick once geocoding is finished (`POST /api/site-catalog
{action:'circuits'}` runs one now, staff only), the manifest carries
`circuits` and `circuitsTried`, and a transport or service error stops a
pass without marking anything, so a rotated service is a constant to fix
and not 3,000 rows stamped "no circuit".

With the circuits on the rows, `POST /api/site-catalog {sort:'capacity',
minKw}` sorts the WHOLE catalogue by what is left on the circuit and
applies the minimum there; the first page is the county's shortlist. A
staff import strips every circuit (`validate` keeps them only for a server
re-publish, `opts.keepCircuits`), so an uploaded file cannot name one.
Holds are still the browser's ledger: `nameplate − queue` is what the server
sorts by, and the card subtracts the holds it knows about.

**ComEd rotates the service name monthly** (`…_JUN2026` stopped answering
with a 403 on 22 Sep 2026; `…_SEP2026` is current). Every browser read now
goes through the same-origin `/comed-proxy` (`api/comed-proxy.js`, edge
cached an hour, rate-limited per address), which names the service in one
place. The Cloudflare worker in `workers/` carries the same constant for
its parcel and Socrata routes and is redeployed with wrangler separately.

### The property card

A listing card leads with what a buyer asks first: asking price, value,
last sale, days on market, owner and contact. The imported snapshot carries
the asking price and the size; every other figure prints **pending API
integration** until the Crexi data agreement is live, at which point
`omega-site-market.js` fills the same lines from the metered detail lookup
(and the assessor layer already fills value and owner where a county
publishes them).

**Capturing the listing page.** The search cards never carried the rest;
the listing page does. In the catalogue panel, staff drag the **OMEGA
capture** bookmarklet to the bookmarks bar, open a listing on Crexi (the
card's link), click the bookmark once per listing, then click it anywhere
on Crexi and press **Download file**, and import that file with **Import
captured listing details**. `api/_lib/listing-detail.js` reads the page
text (the price line "Unpriced | 1 day on market | Updated 1 day ago", the
Details grid, the broker cards and "Listed by …") into typed fields on the
row (`detail`, plus the trimmed `detailText` for re-parsing), via `POST
/api/site-catalog {action:'details'}`, staff only, 100 captures per call.
A capture for a listing that is not in the catalogue is reported and
skipped. **A page at a time:** **Copy listing links for this page** puts
the links of every listing on the current catalogue page that has no
details yet on the clipboard; on Crexi, the bookmark's **Capture a list**
takes that paste and walks the listings in a second window, about five
seconds each (a human pace, at most 150 per run), saving each and
downloading the file when it finishes. `scripts/test-crexi-capture.js`
runs the bookmarklet against a stand-in for crexi.com. Owner and sale history live on Crexi's Record tab behind the
Intelligence subscription and are not on the page, so those lines still
say "pending API integration". Phone and email are masked until "View
phone number" is clicked on the page; click first, then capture. One page
per click for listings under review; a bulk crawl waits for the Crexi data
agreement. Page documents now hold 50 rows (a captured row is larger).

### Call the owner

**Call** on the card, and step 5 of the drawer: every name and number the
record knows, each labelled (owner, business on site, listing broker,
with "number masked on Crexi" where the page hid it); a talk track built
from this site's circuit, battery size and the priced lease offer, with a
broker version when the first contact is a broker; a place to save an
owner name or number found elsewhere (onto the saved site's `ownerName`
and `ownerPhone`); and a call log that appends to the site's notes so the
team sees it. Logging a call on an unsaved site stars it first. Nothing
dials: numbers are tel: links.

### The phone app

`/sitefinder-app` (`portals/sitefinder-app/`) is the same sales process on a
phone, installable from the home screen like the SkyFund app: Find (near
me, or a search, sorted by available kW), Site (facts, fit, lease offer and
proposal, call sheet, star), Saved, Account. Same workspace, same APIs and
shared runtime files, nothing copied. `scripts/test-sitefinder-app.js`.

The Find list is the county sorted by available kW: the app asks the
server for `sort:'capacity'` with the Min kW box applied there, so "Min kW
1000" is every listing in the workspace on a circuit with a megawatt left,
not the hundred nearest rows filtered. A row that arrived with its circuit
seeds the ledger and is not asked of the map layer; only a row the worker
has not reached yet is read from the polygons in view.

### Which product, how many

"What fits here" ranks FEWEST UNITS FIRST, then closest to the need
(`OmegaBessCatalog.fit`, `scripts/test-catalog-fit.js`). A 3 MWh need is
one 3.4 MWh container, not four 760 kWh cabinets; a 1,000 kWh ask is one
760 kWh cabinet at 3 h, flagged as the closest single product. Where the
sheet states AC kW the count must cover the power too.

### The host lease offer

Step 7 of the drawer, and **Lease offer** on the card: "rent us the pad
for this battery and we pay you X a month for N years." `POST
/api/site-lease` prices it from the rate card in
`api/_lib/site-lease.js` (pad rent per acre plus a capacity rent per kW,
escalated over the term, floored for small systems). The bands are built
from published 2024–2026 host-lease benchmarks listed in
`RATE_CARD.sources` (storage ground leases per acre, rooftop host leases
per kW) and are tuned per market as signed comps come in. A rep receives
the low/base/high rent and never the rates; staff see the build-up and
the sources.
`omega-site-lease.js` prints the two-page host proposal (Print / Save as
PDF). It is the battery sibling of the compute land lease
(`api/compute-lease.js`), which is fiber-gated and prices a different pad.

### Cost to us: buy the building or lease the pad

The lease offer is what we would pay the owner. **Cost to us** (section 8
on the desktop card, the "Cost to deploy" card in the app) is the
company's own number: what it costs to put the battery here under either
route. `POST /api/project-cost` prices the build through the same gate,
org pricing record and model as `/api/price-site`, prices the rent with
the site-lease rate card, and `api/_lib/project-cost.js` composes them:

- **Build**: the installed system at the estimate class the model gives it,
  with the screening incentives shown as a net figure.
- **Buy the building**: asking price (from the captured listing page, else
  the listing, else typed on the card) plus the build. No asking price means
  the route reads "pending API integration"; nothing is made up.
- **Lease the pad**: rent over the term at the base offer plus the build.
- **The verdict**: which route costs less over the term, by how much, and
  the year cumulative rent reaches the asking price. Buying leaves the
  company owning the building, which the sentence says.

`omega-project-cost.js` renders the block in both products; nothing in the
browser adds a number. Tests: `tests/project-cost.test.js` and the two
browser tests.

### About Crexi

Crexi **does** publish a Listing API, unlike PropertyShark. Two things before
budgeting time against it:

1. **It is a partnership, not a signup.** Their help centre routes it through
   `integrations@crexi.com` and scopes it to brokerages and real-estate data
   providers.
2. **The documented API is oriented at getting listings ONTO Crexi** —
   syndication inbound. Pulling their marketplace out is a data agreement and a
   different conversation. Ask for outbound explicitly or the first call will
   be about the wrong product.

What Crexi is good for here is narrow, and worth being clear about: it covers
**what is on the market**. A for-sale or for-lease listing carries a verified
address, building size, year built, zoning and a named broker — exactly the
fields a county parcel file is worst at. It does not cover the owner-occupied
industrial building that has never been listed, which is most of the target
set. So it is registered `enrichOnly: true` and the source picker refuses to
select it as a primary source, with the reason on screen.

A listed site also changes the sales approach, which is why it gets its own
line on the card rather than being buried: the buyer signs the twenty-year
lease, not the seller.

Enrichment is one billed lookup per site opened, cached for the session, never
in bulk over a sweep. A sweep returns hundreds of parcels and a rep opens
twenty; per-record billing across the whole set is a bill nobody approved.

Worker routes: `{PROXY}/crexi/search` and `{PROXY}/crexi/detail?q=`.
`fromCrexi()` is the only place their field names appear, and every one is a
placeholder until a live record is in hand.

### About PropertyShark specifically

**PropertyShark does not publish a documented public REST API.** What exists is
enterprise/bulk data agreements negotiated directly with them, or third-party
scrapers of their site that violate their terms and break without notice.

I have not wired an endpoint I could not confirm. The adapter is written and
the field mapping is isolated to exactly one function (`fromPropertyShark`),
but **every field name in it is a placeholder** and must be checked against a
live record before it goes in front of a customer. Vendor and county schemas
have not matched their own documentation twice on this platform already.

Realistic options, roughly in order:

1. **The harvest pipeline you already run.** `clearsky-power-prospector`
   already joins hosting capacity to parcels, owners, business licences and
   metered energy, offline, with paging and resume. The `harvest` provider
   reads its output directly. This is the only version of this that does not
   silently truncate, and it costs nothing extra.
2. **PropertyRadar** — publishes a real documented REST API with 250+ search
   criteria, owner data, and phone/email append. Note their terms restrict
   end-user-only use unless you go through their partner/OAuth programme,
   which matters because you resell tenant instances.
3. **Regrid / ATTOM / Reonomy** — bulk parcel and C&I data with real contracts.
4. **PropertyShark enterprise** — worth a call, but budget for a negotiation
   rather than an API key.

### Worker contract

Whatever the source, it routes through the Cloudflare worker, not the browser.
Two reasons, both hard blockers: CORS will reject a browser origin, and the API
key would sit in client JavaScript on a per-record-billed contract.

Expected routes, to be added to the existing worker:

```
GET {PROXY}/listings/search?minLat=&maxLat=&minLon=&maxLon=&types=&minSqft=&limit=
GET {PROXY}/listings/detail?id=
```

Both return `{ results: [...] }`. The worker owns the vendor key and the
vendor's own pagination.

### Adding a provider

Implement `search(bbox, filters, cb)` and optionally `detail(id, cb)`, return
the shape in `S.NORMALIZED`, and stamp `src` on every record. Energy figures
carry `{value, src}` where src is `metered`, `modelled` or `proxy` — a modelled
kWh presented as measured is the failure mode that ends up in front of a
customer, so the UI labels it on every surface.

## Sample data

The demo provider is deterministic — the same viewport produces the same
properties on every reload, because a demo that reshuffles itself looks broken
to a customer. Circuits are assigned on a ~1 mile spatial grid so neighbouring
parcels genuinely share a feeder; a random assignment would never exercise the
ledger, which is the whole point.

Consumption is modelled from building type and floor area using C&I EUI figures
and load factors, converted at 3.412 kBtu/kWh. Peak shaving is screened at 15%
of peak at 2 hours, which is the standard opening assumption and needs interval
data to go deeper. Demand charges are shown as an $8–14/kW-month range, never a
single number, because rate class, supply contract and PJM capacity all move it.

Everything sample-derived is labelled **Sample data** in the header chip and
disappears the moment a real provider is selected.

## Tests

```
node test.js
node test-shards.js
node test-biz-card.js
python3 test_biz_join.py
```

`test.js` — 46 assertions covering the ledger: queue subtraction, neighbour
blocking, the oversell refusal, self-edit not being self-blocking, firm vs soft
expiry, automatic lapse, release, oversubscription surfacing, and provider
determinism.

`test-shards.js` — 15 assertions covering sharded parcel loading against a
faked `document.head`: only the counties in view download, each downloads once,
panning pulls the next one, a shard that is not deployed is **named** rather
than quietly shortening the list, and that failure stops being reported once
the rep pans away from that county.

`test-biz-card.js` — 17 assertions that the enriched fields survive the trip
through the provider: the operating business leads and the owner of record
sits underneath, the source is labelled as a permit or as OpenStreetMap,
`bizKind` actually changes the modelled type, a parcel with no business falls
back to the owner rather than going blank, and nameplate is still handed to
the ledger un-netted.

`test_biz_join.py` — 21 assertions on the join itself, offline against
fixtures: a business claims the parcel it is on, one beyond the radius claims
nothing, the nearer of two wins, the same operator in both sources becomes one
record with EPA's name and OSM's phone, an EPA row with no coordinates is
skipped rather than crashed on, and a polygon over one parcel is not called a
park.

## Open questions

1. **Who can break someone else's hold?** Right now anyone in the org can
   release any claim. The alternatives are: only the holding rep, only an
   admin, or anyone but with a notification. This is a floor-politics question
   more than a technical one and I did not want to guess.

2. **Do you want server-side oversell enforcement?** Firestore rules cannot sum
   a query, so the arithmetic check only exists in the browser. Closing that
   properly means a Cloud Function running the write as a transaction against a
   per-feeder rollup document. Worth doing if reps ever get direct API access
   or if a disputed claim would cost a deposit; skippable if the client is the
   only writer.

3. **Should a firm claim also age out?** Applications and IAs never expire
   here. A withdrawn application that nobody updates blocks a circuit forever.
   A 12- or 18-month review prompt would catch it without weakening the lock.

4. **Resolved: saved-site persistence.** Saved Site Finder records use the
   existing `sites` collection; holds remain in `capacityAllocations`, joined
   by `siteId`. Saving does not change a CRM stage or place a capacity hold.
   Existing attribution, notes and human edits are preserved. New rows start
   at the existing `target` stage. Existing county-PIN CRM rows are not merged
   speculatively into coordinate-keyed records.

5. **Resolved (2026-12-29): which hosting-capacity field a BESS claim rests
   on.** ComEd's net load capacity, `EV_HC_kW`: the owner's call ("Use net
   load"), asked after ComEd's H321 read 0 kW here beside 2,810 kW of net
   load capacity on ComEd's own map. The queue is generation waiting to
   connect and is not taken off the load side; where ComEd publishes no load
   side the figure is `BESS_HC` less the queue, as it always was. Until that
   day a claim rested on `BESS_HC`, the smaller of ComEd's net generation
   capacity (`PV_HC_kW`) and its net load capacity. The card still says each
   of the three figures under ComEd's own name (2026-12-23; it used to print
   `BESS_HC` under "Estimated Net Load Capacity"), and what the generation
   side has rides under the battery's figure, in amber where it is zero or
   taken by the queue: a battery that discharges to the grid uses that side
   too. The same day the rule was extended to every utility the registry
   reads a load side from (25: `listing-circuit.js LOAD_SIZED`); a utility
   that publishes generation only keeps its figure and says so. See
   `docs/HOSTING-PJM.md`, seventh to ninth passes; the eighth carries what
   the rule moves on ComEd (5,266 circuits with a figure where 2,651 had
   one, 2,580 of them with no generation capacity left).

   **Nothing a published figure says is a stop** (2026-12-29, the owner's
   rule: hosting capacity is verified manually first, and the tool never
   declares a site No-Go from it alone). A circuit with nothing published,
   with no load capacity, or taken by the utility's queue reads *Under
   review*, in amber, with what was read, what to ask, and **Verify on ComEd
   map**. Only a circuit our own claims hold says so as a fact of ours. One
   line on the card, the **storage verdict**, says which battery the two
   sides describe: export-capable up to the smaller side, non-export or
   limited-export behind the meter up to the load side (export needs the
   utility's study), or the utility's pre-application report where nothing
   is published on the load side.

   **The names are ComEd's.** The card's substation is ComEd's `SS`
   (TDC457) with its alias `SS_N` (S0589) beside it; the row's `sub` is the
   alias and was printed as "Substation". The feeder's alias (`FDR_N`) and
   "Battery Profile exists?" (`FDR_BP`) are shown too. What every ComEd
   field means, confirmed from ComEd's own map configuration, is in
   `docs/HOSTING-CAPACITY.md`, *ComEd's fields, confirmed*.

   **What a saved site and an export keep.** `loadCapacityKw`,
   `generationCapacityKw`, `hostingCapacityKw` and `capacityBasis` on the
   saved site; `load_capacity_kw`, `generation_capacity_kw`, `both_ways_kw`,
   `published_queue_kw`, `capacity_basis`, `feeder_alias`,
   `substation_name`, `substation_alias` and `battery_profile` in the CSVs.

## Known gaps

- **One county of twenty-five is verified.** Cook. Will is the one to do next —
  the I-80/I-55 intermodal corridor is the densest warehouse concentration in
  the territory. Until a county is verified it contributes no shard, and the
  map is honest about that rather than looking empty.
- **Cook's redistribution licence is unresolved.** At least one Cook hosted
  parcel layer forbids re-serving over a network without written permission.
  Which layer that covers needs confirming before the Cook bundle ships to
  tenants — it is the one county where shipping the data may not be ours to do.
- **The legend/colour mismatch in ComEd Atlas is not addressed here.** Still
  outstanding from the earlier deck work.
- `index.html` in the Walters deployment is still a fork pending upstream merge.
- Map tiles come from CARTO. If tenants need a different basemap or an offline
  one, that is a one-line change in the page.

## Listings in an area search, territory tags, export columns (2026-12-08)

*Search this area* asks the listing snapshot for the map's box (one bounded
request for each listing set the map draws, the 250 with the most capacity in
each; a listing held in two sets is listed once) and shows those listings as ordinary
sites beside the property records, with or without *Imported listings* ticked
in the map key. Outside ComEd, where there are no property records, the list is the
workspace's listings in the view on their own. `api/site-catalog.js tagsOf` is the one territory rule
(`ComEd`; the market only where the serving utility decides it, through
`omega-iso-market.js`): rows carry `tags`, `select()` takes `tag`, pins carry
the bits at `[10]` (`[9]` says the circuit was read from a utility other than ComEd), the page's **Territory** filter and chips read it, and both
exports have a tags column. The exports also carry the full address, the
Crexi link and listing number, a Google Maps link and the contacts on file
(the page export: the Call sheet's list; the listing export: the brokers of a
captured listing page, blank until one is captured).
