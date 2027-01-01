<!-- © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. -->
# Omega Maximus: the client proposal and the site host agreement

2026-12-29. Tommy: "we need to be able to use it just like we did with the
other editor to really get out good proposals to potential clients", and, of
a site host agreement he uploaded: "the deluxe editor would push out for the
site a SHA with this format so it can be executed and we can edit the terms
and the details of the parties signing kinda like in docusign".

Both start from a drawing saved in Omega Maximus (`/editor-v2`) and both are
on its **Outputs** panel: *Client proposal* and *Site host agreement*. Each
needs the drawing saved to the workspace and a real site address on it.

## 1. Client proposal

A priced proposal, a quote and a site map for the workspace's own customer,
from the drawing as it stands. It is the SAME record, door, renderer and
public page as Omega Prime's proposal (`customer_quotes/{qt-…}`,
`api/customer-quote.js`, `omega-quote-deck.js`, `quote.html`); a Maximus
proposal is a second **source** of that record, `source: 'design'`.

| Piece | File |
|---|---|
| The drawing read, the system, the plan, the price, the scope (pure) | `api/_lib/design-quote.js` |
| The shared quote rules, with the design branch | `api/_lib/customer-quote.js` |
| The door | `api/customer-quote.js` |
| The deck (Proposal · Quote · Site map) | `omega-quote-deck.js` |
| The dialog in the editor | `omega-editor-v2-proposal.js` |

- **Priced on the server, from the saved drawing.** The door reads
  `projects/{id}.editorV2`, counts it with the editor's own Run
  (`omega-editor-v2-run.js quantities`) and prices it with the one cost
  engine (`editor-cost.js rollup`). The rep sets a margin (default 20%) or a
  total; a body never names a total the server did not work out.
- **The customer never sees cost, margin or markup.** The customer view is
  built key by key; the rep's panel is marked "For you only".
- **The plan is the drawing**, sanitised and capped (`CAP` in
  `design-quote.js`), stored flat (Firestore refuses nested arrays), drawn in
  feet with a north arrow, a scale bar and a schedule of what is on it.
- **Names are written out for a customer.** A drawing labels gear the way a
  drafter does (PCS, POI, XFMR); the proposal reads "Power conversion system
  (inverter)", "Utility point of interconnection". Any other label is kept
  as drawn.
- **It must be a real site.** A drawing with no site point of its own, or
  the sample's placeholder address, is refused (409) with what to do.
- **A changed drawing makes the proposal stale** (a hash of the drawing):
  the dialog and the Quote Desk say so, and it is saved again before it goes.
- **An approval makes NO Omega Logic order.** A Prime proposal is one
  battery and becomes an order; a drawing is many kinds of equipment. The
  approval is recorded, the rep is told, and the office places the order.
  The door answers 409 to a hand-off for a design; nothing offers one.
- **Access**: Omega Maximus on the plan
  (`package-access.withModuleAnyPlan(caller, 'maximus')`), then the same
  send rules as Prime (own workspace, verified email or `clientAdmin`,
  `sendId` claimed in a transaction, 5 a quote and 50 a workspace a day).
- **Where it shows**: the Quote Desk (`rfq.html#customer`: *Open in
  Maximus*, no hand-off retry), the Projects list and the workspace's In
  flight cards (the server's mirror `projects/{id}.maximusQuote`; the chip
  opens the Quote Desk on that proposal).

## 2. Site host agreement

The agreement a developer signs with the owner of the ground, in the format
of the uploaded form: the cover table, the recitals, Sections 1 to 24, the
signature block and Exhibits A to D.

| Piece | File |
|---|---|
| The standard form, as data (24 sections, 78 clauses, 91 editable terms) | `api/_lib/site-host-form.js` |
| The one rule (pure): fields, prefill, document, fingerprint, status machine, views | `api/_lib/site-host-agreement.js` |
| The door | `api/site-host-agreement.js` |
| The renderer | `omega-sha-doc.js` |
| The dialog in the editor | `omega-editor-v2-agreement.js` |
| The Word file: one writer, two callers (the editor's Word button, a desk's script) | `api/_lib/sha-docx.js`, `scripts/site-host-word.js` |
| The public signing page | `agreement.html` (`/agreement?id=&key=`) |

- **No company is written into the form.** The developer's name, short
  name, contact, email, phone, website, tagline and every commercial figure
  are fields. They are filled from the workspace's own records (the company
  record, the workspace record, its last agreement) and each says where it
  came from; nothing is invented and a blank stays `[●]`.
  `scripts/tests/tsitehostagreement.js` scans every file of the feature for
  the uploaded form's own company details and fails on one.
- **Filled from the drawing**: the site address (and the governing-law
  state read off it), the parcel number where the parcel record carries
  one, the battery's power, energy, count and (when the drawing names one
  make) model, a compute co-location when racks are drawn, the project
  footprint from the fenced yards (else the pads), and Schedule B-1, the
  site plan in feet. The deployment configuration and the term option are a
  person's choice.
- **Everything is editable**: the parties and who signs for each, the
  effective date, the term option, the ground-lease rate and escalation, the
  fees, governing law and venue, the notice addresses; and the wording of
  any clause, each changed clause listed against the standard form and
  restorable.
- **Word** (2027-01-01): the dialog's *Word* button downloads the agreement
  as an editable .docx: the same document the preview shows, the plan drawn,
  every blank highlighted and listed. It is a working draft; an edit made in
  Word does not come back into the editor, and it carries no signature.
- **Status**: draft → out for signature → executed, or declined, or voided.
  Sending is refused while a blank is left unless the sender says to send it
  as it is. Editing a sent agreement returns it to draft: the links stop
  opening it and any signature on it is gone.
- **Signing**: each signer gets their OWN link (a 48-hex key; only its
  sha256 is stored). They type their name, title and signature and tick a
  consent box. The developer's signatory may instead sign inside the editor,
  on their own verified account. When both have signed, each is mailed a
  link to the executed copy, which carries the signatures and a certificate.
- **The fingerprint**: a SHA-256 of exactly the document shown. A signature
  is refused if the document changed since the page was opened.
- **Exhibit C (bank details) is never collected.** It prints as lines to
  complete by hand, with a note that says so. No field can hold an account
  or routing number, and a body that names any other key is refused.
- **Access**: the project's own workspace; Omega Maximus on the plan to
  prepare or send; a verified email or an owner or administrator of an
  active client; never a viewer for a change. 5 sends an agreement and 50 a
  workspace a day. Records are `site_host_agreements/{sha-…}`, Admin SDK
  only (stated in `firestore.rules`; rules deploy by hand).

### What a signature here is, and is not

It is an electronic signature with a record: who signed, their title, what
they typed, their consent, when, by which emailed link or signed-in account,
and the fingerprint of the exact document they saw.

It is **not** an identity check beyond the link reaching that email address,
**not** a sealed, tamper-evident PDF of the kind a signing service issues,
and **not** a notarisation. Exhibit D, the recordable utility and access
easement, is signed and recorded separately where a utility requires it.
Whether this is enough for a given 15 or 20 year agreement over real
property is a question for counsel before it is relied on.

## 3. The battery a guided build draws

The BESS, topology, compute and engineering builds drew ONE 20 × 8 ft box for
any battery from 50 kW to 20 MW. `api/_lib/guided-build.js` now draws the
enclosures the energy needs:

- **The reference** is a 20 ft liquid-cooled LFP container: 20 × 8 ft, up to
  5,000 kWh (`BESS_REF`). A battery at or under that is the one box it
  always was.
- **Your own product**: *kWh per enclosure*, *Enclosure length* and
  *Enclosure width* (advanced fields on the BESS and topology builds) draw
  that product instead, and the build says "as entered".
- **The block** is a near-square grid, each enclosure named and carrying its
  share of the kW and kWh (the shares add up exactly), fed on a bus beside
  the block and never through an enclosure.
- **At most 48 enclosures a build**; past that the build is refused with
  what to change.

## 4. The editor's quality pass (2026-12-29)

Tommy: "make sure the deluxe version is functional and working pristine".
The editor was walked end to end in Chromium on a desktop, a tablet and a
390 px phone, and what was broken was fixed, each fix held by a test.

**Fixed**

- *Files that come out*: a project file whose name holds a dash or a middle
  dot re-imports (every download went through a byte path that cut such
  text; only a PDF is bytes now); DXF writes non-ASCII text as `\U+XXXX`;
  the drawing PDF prints dashes and dots, names its units and fills its
  arrays; the cost report names its lines (it printed "Line" on each); the
  bill of materials lists conduit by kind, modules, and the pads, fence and
  bollards switched on (it listed the boxes only); Takeoff rounds kW.
- *Editing*: Undo and Redo keep the selection; Delete leaves a locked layer
  alone; a copied or duplicated unit keeps its fence and bollards; Align,
  Distribute and Ungroup with nothing to do add no undo step; Properties
  refuse an impossible size or kW and say why; an array's note follows its
  mount, setback and kW; the Setback tool works as its prompt reads; a key
  typed after clicking the plan goes to the command line; every action says
  what it did.
- *Never a browser popup*: Feedback used `window.prompt`, which an embedded
  browser answers with nothing; it is a dialog on the page now.
- *The module lock*: the editor behind the lock card still took Ctrl+A and
  Delete; it is inert now.
- *Phone and tablet*: a two-row header at 900 px and under, so the controls,
  the Details drawer and the next-step button are reachable and nothing
  covers Outputs or the command line; 3D opens on the whole site on an
  upright phone.
- *3D names* no longer pile up on a multi-build site: a name with no clear
  place is left off (gear first, conduit last).
- *The sample drawing*: its transformer and meter stood on the first row of
  tables.

- *The solar year is for the array as drawn* (fixed after the pass, the same
  day; Tommy: "fix the solar production figure so it matches what's drawn").
  Analyze › Generation showed a year for a second, denser layout of the
  first array's outline (998 kW-DC on the sample, where 603 are drawn), so
  year-one kWh matched neither the cost nor the value stack. The solar
  design now lays every array out with the drawing's own rule and runs the
  year on the kW-DC the drawing shows; see §5.

**Found, not fixed**

- Takeoff leaves out pads, fence and bollards, which the Run and the sheets
  count. A DER "Solar PV" block counts in Takeoff both as solar and as
  generation (cost counts it once).
- A guided build's unit takes a pad, fence or kW only after it is ungrouped
  (Ctrl+Shift+G); there is no Ungroup button on the ribbon.
- A click near a unit can pick the conduit over it.
- With Icons on and zoomed far out, icons overlap.
- The Parcel lines card stays open over the plan after Use as site boundary
  until it is closed; on a phone the open Details drawer covers 3D, Outputs
  and Run until Details is tapped again.
- DXF import brings array tables back as loose polygons, every layer on
  Site.
- The ribbon is long with no scroll cue; Help is hidden at 900 px and under.
- The slope reading is lost after undo then redo.
- `guides/editor/Omega-Maximus.pdf` was NOT retaken (it needs the network);
  its 3D names and phone header have changed.

**Against the competitor's list** (Glint Solar): site screening, buildable
area with setbacks and slope, PV layout, BESS layout, 3D terrain and a
photo-real presentation image are all in Maximus. **Not in Maximus**: noise
analysis (nothing), site-wide cut and fill (only a level-pad figure per pad
and trench length over terrain), wetland, floodplain and easement layers in
the buildable area, KML or shapefile in or out, and an access-road tool.

## 5. Checks

- `scripts/tests/tdesignquote.js`, `scripts/test-customer-quote.js` (the
  design cases), `scripts/tests/tquotedesk.js`, `scripts/tests/tprimelinks.js`
- `scripts/tests/tsitehostagreement.js`, `scripts/test-site-host-agreement.js`
- `scripts/tests/tguidedbuild.js`, `npm run test:editor-v2`,
  `scripts/tests/teditorv23d.js`, `scripts/render-editor-v2.js`
- In Chromium, on the test doubles, desktop and a 390 px phone:
  `scripts/render-maximus-proposal.js`, `scripts/render-site-host-agreement.js`
  (both in `check:editor-v2` and `check:pages`)

## 6. Not built, and not verified

- **Nothing live was exercised**: real mail, Firestore, the deployed rules
  and a Vercel deploy were doubles or untouched. The proposal's site map was
  checked without live imagery.
- **No PDF file.** Print uses the browser; Download is a self-contained HTML
  document. Page numbers and the running header rely on CSS page boxes,
  which not every browser prints.
- **The agreement**: one signer a party; a typed signature only; clauses can
  be reworded or restored but not added, removed or reordered; voiding mails
  nobody; no reminders and no link expiry; after execution a change is a new
  agreement; its standing is shown only in the editor's dialog (not yet on
  the Projects list or the workspace home).
- **The proposal**: no Omega Logic order from an approval (above); browsers
  other than Chromium were not run.
- **Rate limits on the public signing page** (views, sign attempts) are per
  server instance; the daily send limits are counted in Firestore.

## 5. The solar year is for the array as drawn (2026-12-29)

Tommy: "fix the solar production figure so it matches what's drawn."

**What was wrong.** The browser sent the solar design ONE outline (the first
array's lot, or the largest shape) and the engine packed modules into it by
its own rule: a solstice row pitch, a tilt and azimuth it searched for, no
table gaps. That is a real design, but it is not the one on the drawing. On
the sample it answered for 998 kW-DC while the drawing, the cost and the
value stack all read 603. A second array, a solar block placed as
equipment, a kW-DC typed by hand, a kW-DC target, a typed table size and a
layer switched off were all ignored.

**The rule now.** ONE layout rule, `omega-editor-v2-geom.js layoutArray`,
which the editor draws with (`OmegaEditorV2Doc.arrayLayout`) and the server
reads by a literal `require` (`api/_lib/solar-design.js`). The browser
sends every array as drawn (`omega-editor-v2-solar.js payload`: the outline
and the fields its tables are laid out from, each solar block with its kW,
the obstructions on a layer that is switched on, a building at its own
height). The engine lays each array out with that rule, runs the year on the
kW-DC the drawing shows, and adds the arrays up. The answer carries
`summary.drawnKwDc`, `summary.asDrawn`, an `arrays[]` row an array and
`left[]`.

- **Energy is on the drawn kW-DC**, also when the string plan leaves a few
  modules unstrung. The report says how many; the price and the bill of
  materials count what is strung.
- **Tilt is one rule**, `G.arrayTilt(mount, lat)`, the 3D view's: a rooftop
  table 10°, a carport 5°, a tracker flat at rest, a fixed ground table
  three quarters of the latitude held between 10° and 35°. Rows face due
  south (north of the equator), as they are drawn. The engine does not
  re-aim a drawn array.
- **Row pitch is the drawing's**: the table's depth over the ground
  coverage. Row-to-row shade is read at that pitch (a roof takes none, the
  engine's own rule for a roof).
- **A solar block** (equipment, key `pv`) is run at its own kW as a fixed
  ground array with no rows and no shade read, and the assumptions say so.
- **Another module** chosen in the report dialog is counted onto the same
  tables by its own size. The kW-DC then differs from the drawing's, the
  answer keeps both (`asDrawn` false) and the report and Analyze say why. A
  kW-DC typed by hand is kept whatever the module.
- **An array the design cannot run** (too small for one string) is named in
  `left[]` with its kW-DC and the reason; the year covers the rest and says
  so. Alone, it is refused with the reason.
- **Nothing drawn**: the dialog still answers what the largest outline could
  carry (the engine's own packing, as before), says it is not the
  project's, and stores nothing. Run puts a year on the project only for
  what is drawn.

**Where it is read.** Analyze › Generation and the summary's Energy line
print the year only with what it covers: "For the 602.6 kW-DC on the
drawing, as drawn.", or in red that the drawing has changed, that the run
covers part of it, or that the year is from a run kept from before this fix
(which laid the outline out again) and should be run again. The 3D view's
object card takes an array's energy from the stored year when it is for that
array as drawn, else says its figure is an estimate. Run asks for the year
whenever the drawing carries solar (it skipped a drawing with only a solar
block).

**Not changed.** The outline road (`boundary` with no `arrays`), which
`api/_lib/solar-site-main.js` and the validation site use, answers exactly
as before (six cases compared field for field). Site Map is not touched.
A project that already holds a year from before this fix keeps it until Run
or the solar design is run again; Analyze says so until then.

**Not built.** The row-to-row shade of a drawn roof is not read (the
engine's rule for a roof). East-west tables are not a mount the drawing
has. A drawn array's rows always run east to west, so a rotated array is
not modelled. The year is still the screening weather year the report
names.

Held by `scripts/tests/tsolardrawn.js` (the real browser request through
the real engine: the kW-DC must be the drawing's to the tenth across every
mount and field, and the energy must start from the insolation on that
kW-DC) and `check:editor-v2` (the sample in Chromium, Run on the real
engine).

